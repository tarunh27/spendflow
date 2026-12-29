import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { Expense } from '../models/Expense.js';
import { Project } from '../models/Project.js';
import { Customer } from '../models/Customer.js';
import { Quotation } from '../models/Quotation.js';
import { Invoice } from '../models/Invoice.js';
import {
  buildPaymentProofFilename,
  getPaymentProofExtension,
  hasValidPaymentProofBufferSignature,
  readPaymentProofBuffer,
  resolvePaymentProofPath,
  sanitizePaymentProofName,
  savePaymentProofBuffer
} from '../services/paymentProofStorage.js';
import { recalculateProjectBudget } from '../services/budgetService.js';
import { isBlobStorageConfigured } from '../services/blobStorage.js';

const VALID_PAYMENT_TYPES = new Set(['UPI / GPay', 'Cash', 'Bank Transfer', 'Card', 'Other']);

function isEmployeeAssignedToProject(project, userId) {
  if (!project || !Array.isArray(project.assignedEmployees)) return false;
  return project.assignedEmployees.some((emp) => {
    const id = emp && typeof emp === 'object' && emp._id ? emp._id : emp;
    return String(id) === String(userId);
  });
}

async function resolveExpenseList(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('projectId', 'name code status budget remainingBudget')
      .populate('customerId', 'name code')
      .populate('quotationId', 'quotationNumber status')
      .populate('invoiceId', 'invoiceNumber status')
      .populate('audioSessionId', 'sessionCode status uploadedAt audioDeleted')
      .populate('reviewedBy', 'name email');
  }
  if (current && typeof current.sort === 'function') {
    current = current.sort({ expenseDate: -1, createdAt: -1 });
  }
  return await current;
}

async function resolveSingleExpense(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('projectId', 'name code status budget remainingBudget')
      .populate('customerId', 'name code')
      .populate('quotationId', 'quotationNumber status')
      .populate('invoiceId', 'invoiceNumber status')
      .populate('audioSessionId', 'sessionCode status uploadedAt transcript audioDeleted')
      .populate('reviewedBy', 'name email')
      .populate('auditHistory.actorId', 'name email role');
  }
  return await current;
}

function summarizeExpenses(expenses) {
  return expenses.reduce(
    (acc, item) => {
      const amount = Number(item.amount) || 0;
      acc.totalCount += 1;
      acc.totalAmount += amount;
      if (item.status === 'pending') acc.pendingAmount += amount;
      if (item.status === 'approved') acc.approvedAmount += amount;
      if (item.status === 'rejected') acc.rejectedAmount += amount;
      return acc;
    },
    {
      totalCount: 0,
      totalAmount: 0,
      pendingAmount: 0,
      approvedAmount: 0,
      rejectedAmount: 0
    }
  );
}

/**
 * Creates expense read routes with strict employee ownership isolation and filtering.
 * @param {{ ExpenseModel?: typeof Expense, paymentProofStorageDir?: string, requireAuth: express.RequestHandler }} options
 */
export function createExpenseRouter({
  ExpenseModel = Expense,
  ProjectModel = Project,
  CustomerModel = Customer,
  QuotationModel = Quotation,
  InvoiceModel = Invoice,
  paymentProofStorageDir,
  geminiService,
  blobClient,
  requireAuth,
  requireRole = () => (_req, _res, next) => next()
}) {
  const router = express.Router();

  const manualProofUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter(_req, file, callback) {
      if (!getPaymentProofExtension(file.mimetype, file.originalname)) {
        const error = new Error('Upload a PDF, JPG, JPEG, PNG, or WEBP payment proof.');
        error.statusCode = 400;
        return callback(error);
      }
      return callback(null, true);
    }
  }).single('proof');

  function handleManualProofUpload(req, res, next) {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) return next();
    manualProofUpload(req, res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          ok: false,
          error: 'Payment proof is too large. Maximum allowed size is 10 MB.'
        });
      }
      return res.status(error.statusCode || 400).json({
        ok: false,
        error: error.message || 'Invalid payment proof upload'
      });
    });
  }

  router.use(requireAuth, requireRole('employee', 'admin'));

  router.post('/', handleManualProofUpload, async (req, res, next) => {
    try {
      const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
      if (!projectId || !mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ ok: false, error: 'Please select a valid project.' });
      }
      const project = await ProjectModel.findById(projectId);
      if (!project) {
        return res.status(404).json({ ok: false, error: 'Selected project not found.' });
      }
      if (project.status !== 'active') {
        return res.status(400).json({ ok: false, error: 'Expenses can only be added to active projects.' });
      }
      if (req.user.role !== 'admin' && !isEmployeeAssignedToProject(project, req.user.id)) {
        return res.status(403).json({ ok: false, error: 'You are not assigned to this project.' });
      }

      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const name = typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 100)
        : `${category}: ${description}`.slice(0, 100);
      const amount = Math.round(Number(req.body?.amount) * 100) / 100;
      const currencyRaw = typeof req.body?.currency === 'string' && req.body.currency.trim()
        ? req.body.currency.trim().toUpperCase()
        : 'INR';
      const paymentType = VALID_PAYMENT_TYPES.has(req.body?.paymentType) ? req.body.paymentType : 'Other';
      const recordType = ['Site expense', 'Supplier bill', 'Customer payment'].includes(req.body?.recordType)
        ? req.body.recordType
        : 'Site expense';
      const expenseDate = req.body?.expenseDate ? new Date(req.body.expenseDate) : new Date();

      if (!category || !description) {
        return res.status(400).json({ ok: false, error: 'Category and description are required.' });
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ ok: false, error: 'Amount must be greater than 0.' });
      }
      if (!/^[A-Z]{3}$/.test(currencyRaw)) {
        return res.status(400).json({ ok: false, error: 'Invalid 3-letter currency code.' });
      }
      if (Number.isNaN(expenseDate.getTime())) {
        return res.status(400).json({ ok: false, error: 'Invalid expense date.' });
      }

      let customerId = null;
      if (req.body?.customerId) {
        if (!mongoose.Types.ObjectId.isValid(req.body.customerId)) {
          return res.status(400).json({ ok: false, error: 'Invalid customerId.' });
        }
        const customer = await CustomerModel.findById(req.body.customerId);
        if (!customer || customer.isDeleted) {
          return res.status(404).json({ ok: false, error: 'Selected customer not found.' });
        }
        customerId = customer._id || customer.id;
      }

      let quotationId = null;
      if (req.body?.quotationId) {
        if (!mongoose.Types.ObjectId.isValid(req.body.quotationId)) {
          return res.status(400).json({ ok: false, error: 'Invalid quotationId.' });
        }
        const quotation = await QuotationModel.findById(req.body.quotationId);
        if (!quotation || quotation.isDeleted) {
          return res.status(404).json({ ok: false, error: 'Selected quotation not found.' });
        }
        quotationId = quotation._id || quotation.id;
        if (!customerId && quotation.customerId) customerId = quotation.customerId;
      }

      let invoiceId = null;
      if (req.body?.invoiceId) {
        if (!mongoose.Types.ObjectId.isValid(req.body.invoiceId)) {
          return res.status(400).json({ ok: false, error: 'Invalid invoiceId.' });
        }
        const invoice = await InvoiceModel.findById(req.body.invoiceId);
        if (!invoice || invoice.isDeleted) {
          return res.status(404).json({ ok: false, error: 'Selected invoice not found.' });
        }
        invoiceId = invoice._id || invoice.id;
        if (!customerId && invoice.customerId) customerId = invoice.customerId;
      }

      const proofFile = req.file;
      let proofFields = {};
      if (proofFile) {
        if (!hasValidPaymentProofBufferSignature(proofFile.buffer.subarray(0, 12), proofFile.mimetype)) {
          return res.status(400).json({
            ok: false,
            error: 'Payment proof contents do not match the selected image or PDF type.'
          });
        }
        if (typeof geminiService?.verifyPaymentProofAmount === 'function') {
          const verification = await geminiService.verifyPaymentProofAmount({
            buffer: proofFile.buffer,
            mimeType: proofFile.mimetype,
            expectedAmount: amount,
            expectedCurrency: currencyRaw
          });
          if (!verification?.amountVisible || verification.detectedAmount === null) {
            return res.status(400).json({
              ok: false,
              error: 'Could not detect a paid amount on the uploaded payment proof.'
            });
          }
          if (!verification.matches) {
            return res.status(400).json({
              ok: false,
              error: `Uploaded payment proof shows ${verification.currency || currencyRaw} ${verification.detectedAmount}, which does not match expense amount ${currencyRaw} ${amount}.`
            });
          }
        }
        const filename = buildPaymentProofFilename(proofFile.mimetype, proofFile.originalname);
        await savePaymentProofBuffer({
          buffer: proofFile.buffer,
          filename,
          mimeType: proofFile.mimetype,
          directory: paymentProofStorageDir,
          blobClient
        });
        proofFields = {
          proofMimeType: proofFile.mimetype,
          proofFilename: filename,
          proofOriginalName: sanitizePaymentProofName(proofFile.originalname),
          proofSize: proofFile.size,
          proofUploadedAt: new Date()
        };
      }

      const expenseId = new mongoose.Types.ObjectId();
      const expense = await ExpenseModel.create({
        _id: expenseId,
        employeeId: req.user.id,
        projectId: project._id || project.id,
        customerId,
        quotationId,
        invoiceId,
        name,
        recordType,
        category: category.slice(0, 60),
        description: description.slice(0, 300),
        amount,
        currency: currencyRaw,
        paymentType,
        expenseDate,
        submissionSource: 'manual',
        status: 'pending',
        ...proofFields,
        ...(proofFields.proofFilename ? { proofUrl: `/api/expenses/${expenseId}/payment-proof` } : {}),
        auditHistory: [
          {
            action: 'created',
            actorId: req.user.id,
            actorRole: req.user.role,
            note: 'Submitted manually'
          }
        ]
      });

      const projectBudget = await recalculateProjectBudget(project._id || project.id, {
        ProjectModel,
        ExpenseModel
      });

      return res.status(201).json({ ok: true, expense, projectBudget });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  router.get('/:id/payment-proof', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid expense ID' });
      }

      const expense = await ExpenseModel.findById(req.params.id);
      if (!expense || expense.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Expense record not found' });
      }

      const ownerId =
        expense.employeeId && typeof expense.employeeId === 'object' && expense.employeeId._id
          ? String(expense.employeeId._id)
          : String(expense.employeeId);
      if (req.user.role !== 'admin' && ownerId !== String(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only access your own expense records'
        });
      }
      if (!expense.proofFilename) {
        return res.status(404).json({ ok: false, error: 'Payment proof not found' });
      }

      const safeName = sanitizePaymentProofName(expense.proofOriginalName);
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, no-store');

      if (!paymentProofStorageDir && (blobClient || isBlobStorageConfigured())) {
        try {
          const { buffer, contentType } = await readPaymentProofBuffer({
            filename: expense.proofFilename,
            directory: paymentProofStorageDir,
            blobClient
          });
          res.type(expense.proofMimeType || contentType || 'application/octet-stream');
          res.set('Content-Disposition', `attachment; filename="${safeName}"`);
          return res.status(200).send(buffer);
        } catch (err) {
          if (err?.code === 'ENOENT' || err?.name === 'BlobNotFoundError') {
            return res.status(404).json({ ok: false, error: 'Payment proof file not found' });
          }
          return next(err);
        }
      }

      const filePath = resolvePaymentProofPath(expense.proofFilename, paymentProofStorageDir);
      res.type(expense.proofMimeType || 'application/octet-stream');
      return res.download(
        filePath,
        safeName,
        (err) => {
          if (!err) return;
          if (res.headersSent) return next(err);
          if (err.code === 'ENOENT') {
            return res.status(404).json({ ok: false, error: 'Payment proof file not found' });
          }
          return next(err);
        }
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };

      if (req.user.role === 'employee') {
        filter.employeeId = req.user.id;
      } else if (req.query.employeeId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.employeeId)) {
          return res.status(400).json({ ok: false, error: 'Invalid employeeId filter' });
        }
        filter.employeeId = req.query.employeeId;
      }

      if (req.query.projectId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.projectId)) {
          return res.status(400).json({ ok: false, error: 'Invalid projectId filter' });
        }
        filter.projectId = req.query.projectId;
      }

      if (req.query.customerId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.customerId)) {
          return res.status(400).json({ ok: false, error: 'Invalid customerId filter' });
        }
        filter.customerId = req.query.customerId;
      }

      if (req.query.quotationId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.quotationId)) {
          return res.status(400).json({ ok: false, error: 'Invalid quotationId filter' });
        }
        filter.quotationId = req.query.quotationId;
      }

      if (req.query.invoiceId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.invoiceId)) {
          return res.status(400).json({ ok: false, error: 'Invalid invoiceId filter' });
        }
        filter.invoiceId = req.query.invoiceId;
      }

      if (req.query.category && typeof req.query.category === 'string') {
        filter.category = req.query.category.trim();
      }

      if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) {
        filter.status = req.query.status;
      }

      if (req.query.submissionSource && ['voice', 'manual'].includes(req.query.submissionSource)) {
        filter.submissionSource = req.query.submissionSource;
      }

      if (req.query.startDate || req.query.endDate) {
        filter.expenseDate = {};
        if (req.query.startDate) {
          const start = new Date(req.query.startDate);
          if (Number.isNaN(start.getTime())) {
            return res.status(400).json({ ok: false, error: 'Invalid startDate filter' });
          }
          filter.expenseDate.$gte = start;
        }
        if (req.query.endDate) {
          const end = new Date(req.query.endDate);
          if (Number.isNaN(end.getTime())) {
            return res.status(400).json({ ok: false, error: 'Invalid endDate filter' });
          }
          end.setHours(23, 59, 59, 999);
          filter.expenseDate.$lte = end;
        }
      }

      const expenses = await resolveExpenseList(ExpenseModel.find(filter));

      // Overall summary for this user (unfiltered totals so KPI cards always reflect full status breakdown)
      const baseScope =
        req.user.role === 'employee'
          ? { employeeId: req.user.id, isDeleted: false }
          : { isDeleted: false };
      const allScoped = await ExpenseModel.find(baseScope);
      const summary = summarizeExpenses(allScoped);

      return res.status(200).json({
        ok: true,
        expenses,
        summary
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          ok: false,
          error: 'Invalid expense ID'
        });
      }

      const expense = await resolveSingleExpense(ExpenseModel.findById(id));
      if (!expense || expense.isDeleted) {
        return res.status(404).json({
          ok: false,
          error: 'Expense record not found'
        });
      }

      const ownerId =
        expense.employeeId && typeof expense.employeeId === 'object' && expense.employeeId._id
          ? String(expense.employeeId._id)
          : String(expense.employeeId);

      if (req.user.role !== 'admin' && ownerId !== String(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only access your own expense records'
        });
      }

      return res.status(200).json({
        ok: true,
        expense
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
