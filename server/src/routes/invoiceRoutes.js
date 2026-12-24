import express from 'express';
import mongoose from 'mongoose';
import { Invoice } from '../models/Invoice.js';
import { Quotation } from '../models/Quotation.js';
import { Customer } from '../models/Customer.js';
import { Project } from '../models/Project.js';
import { Payment } from '../models/Payment.js';
import { DocumentTemplate } from '../models/DocumentTemplate.js';
import { Counter } from '../models/Counter.js';
import {
  calculateDocumentFinancials,
  computeInvoiceBalanceState,
  roundMoney
} from '../services/financialCalcService.js';
import { generateDocumentNumber } from '../services/numberingService.js';
import {
  readStoredDocument,
  sanitizeDocumentFilename,
  saveStoredDocument
} from '../services/documentStorage.js';
import { generateDocumentFromTemplate } from '../services/templateEngine.js';
import { isValidEmail, normalizeEmail } from '../utils/auth.js';
import {
  deleteTempAudioFile,
  normalizeAudioMimeType,
  readTempAudioBuffer,
  saveTempAudioBuffer
} from '../services/audioStorage.js';

const VALID_PAYMENT_METHODS = ['UPI / GPay', 'Cash', 'Bank Transfer', 'Card', 'Cheque', 'Other'];

function canAccessInvoice(invoice, user) {
  if (['admin', 'accounts'].includes(user.role)) return true;
  const creatorId =
    invoice.createdBy && typeof invoice.createdBy === 'object' && invoice.createdBy._id
      ? String(invoice.createdBy._id)
      : String(invoice.createdBy);
  return creatorId === String(user.id);
}

function buildCustomerSnapshot(customer, override = {}) {
  return {
    name: String(override?.name || customer?.name || '').trim().slice(0, 150),
    contactPerson: String(override?.contactPerson ?? customer?.contactPerson ?? '').trim().slice(0, 120),
    email: String(override?.email ?? customer?.email ?? '').trim().slice(0, 120),
    phone: String(override?.phone ?? customer?.phone ?? '').trim().slice(0, 40),
    address: String(override?.address ?? customer?.address ?? '').trim().slice(0, 400),
    gstNumber: String(override?.gstNumber ?? customer?.gstNumber ?? '').trim().toUpperCase().slice(0, 30)
  };
}

async function resolveInvoiceQuery(query, single = false) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('customerId', 'name code contactPerson email phone address gstNumber')
      .populate('projectId', 'name code status budget')
      .populate('quotationId', 'quotationNumber status grandTotal')
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email');
  }
  if (!single && current && typeof current.sort === 'function') {
    current = current.sort({ createdAt: -1 });
  }
  return await current;
}

export function createInvoiceRouter({
  InvoiceModel = Invoice,
  QuotationModel = Quotation,
  CustomerModel = Customer,
  ProjectModel = Project,
  PaymentModel = Payment,
  DocumentTemplateModel = DocumentTemplate,
  CounterModel = Counter,
  audioUploadMiddleware,
  audioUploadDir,
  templateStorageDir,
  generatedDocsDir,
  blobClient,
  geminiService,
  requireAuth,
  requireRole,
  emailSender
}) {
  const router = express.Router();
  router.use(requireAuth, requireRole('admin', 'accounts'));

  // Invoice reporting summary with date, customer, and status filters
  router.get('/reports/summary', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };
      if (req.query.customerId && req.query.customerId !== 'all') {
        if (!mongoose.Types.ObjectId.isValid(req.query.customerId)) {
          return res.status(400).json({ ok: false, error: 'Invalid customerId filter' });
        }
        filter.customerId = req.query.customerId;
      }
      if (req.query.status && req.query.status !== 'all') {
        filter.status = req.query.status;
      }
      if (req.query.startDate || req.query.endDate) {
        filter.invoiceDate = {};
        if (req.query.startDate) {
          const s = new Date(req.query.startDate);
          if (!Number.isNaN(s.getTime())) filter.invoiceDate.$gte = s;
        }
        if (req.query.endDate) {
          const e = new Date(req.query.endDate);
          if (!Number.isNaN(e.getTime())) {
            e.setHours(23, 59, 59, 999);
            filter.invoiceDate.$lte = e;
          }
        }
      }

      const invoices = await InvoiceModel.find(filter);
      const now = Date.now();
      const nonCancelled = invoices.filter((i) => i.status !== 'cancelled');
      const paidInvoices = nonCancelled.filter((i) => i.status === 'paid');
      const overdueInvoices = nonCancelled.filter((i) => {
        if (i.status === 'paid') return false;
        if (i.status === 'overdue') return true;
        if (
          ['issued', 'partially_paid'].includes(i.status) &&
          i.dueDate &&
          new Date(i.dueDate).getTime() < now
        ) {
          return true;
        }
        return false;
      });
      const unpaidInvoices = nonCancelled.filter(
        (i) => ['issued', 'partially_paid', 'overdue'].includes(i.status) && (Number(i.outstandingAmount) || 0) > 0
      );

      const summary = {
        totalInvoices: invoices.length,
        paidCount: paidInvoices.length,
        unpaidCount: unpaidInvoices.length,
        overdueCount: overdueInvoices.length,
        totalInvoicedAmount: roundMoney(
          nonCancelled.reduce((sum, i) => sum + (Number(i.grandTotal) || 0), 0)
        ),
        totalAmountReceived: roundMoney(
          nonCancelled.reduce((sum, i) => sum + (Number(i.amountReceived) || 0), 0)
        ),
        outstandingBalance: roundMoney(
          nonCancelled.reduce((sum, i) => sum + (Number(i.outstandingAmount) || 0), 0)
        )
      };

      return res.status(200).json({ ok: true, summary });
    } catch (err) {
      return next(err);
    }
  });

  // Voice-to-Invoice extraction
  router.post('/extract-voice', requireRole('accounts'), audioUploadMiddleware, async (req, res, next) => {
    const file = req.file;
    let tempPath = file?.path || '';
    const cleanup = async () => {
      if (tempPath) await deleteTempAudioFile(tempPath, { blobClient }).catch(() => {});
    };

    try {
      if (!file) {
        return res.status(400).json({ ok: false, error: 'Please record or upload an audio file.' });
      }
      if (!file.size || file.size <= 0) {
        await cleanup();
        return res.status(400).json({ ok: false, error: 'The uploaded audio file is empty.' });
      }
      if (typeof geminiService?.extractInvoiceFromAudio !== 'function') {
        await cleanup();
        return res.status(503).json({ ok: false, error: 'Voice invoice extraction service is unavailable.' });
      }

      const mimeType =
        normalizeAudioMimeType(file.mimetype, file.originalname) || file.mimetype;
      let audioBuffer = file.buffer;
      if (!audioBuffer && tempPath) {
        audioBuffer = await readTempAudioBuffer(tempPath, { blobClient });
      } else if (!tempPath && audioBuffer) {
        tempPath = await saveTempAudioBuffer({
          buffer: audioBuffer,
          mimeType,
          originalName: file.originalname,
          uploadDir: audioUploadDir,
          blobClient
        });
      }

      const extracted = await geminiService.extractInvoiceFromAudio({
        buffer: audioBuffer,
        filePath: tempPath,
        mimeType,
        referenceDate: new Date()
      });

      await cleanup();
      return res.status(200).json({ ok: true, extracted });
    } catch (err) {
      await cleanup();
      const statusCode = err.isTimeout ? 504 : err.statusCode || 422;
      return res.status(statusCode).json({
        ok: false,
        error: err.message || 'Failed to extract invoice from audio'
      });
    }
  });

  // List invoices with filters
  router.get('/', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };
      if (req.query.status && req.query.status !== 'all') {
        filter.status = req.query.status;
      }
      if (req.query.customerId && req.query.customerId !== 'all') {
        if (!mongoose.Types.ObjectId.isValid(req.query.customerId)) {
          return res.status(400).json({ ok: false, error: 'Invalid customerId filter' });
        }
        filter.customerId = req.query.customerId;
      }
      if (req.query.projectId && req.query.projectId !== 'all') {
        if (!mongoose.Types.ObjectId.isValid(req.query.projectId)) {
          return res.status(400).json({ ok: false, error: 'Invalid projectId filter' });
        }
        filter.projectId = req.query.projectId;
      }
      if (req.query.quotationId && req.query.quotationId !== 'all') {
        if (!mongoose.Types.ObjectId.isValid(req.query.quotationId)) {
          return res.status(400).json({ ok: false, error: 'Invalid quotationId filter' });
        }
        filter.quotationId = req.query.quotationId;
      }
      if (req.query.startDate || req.query.endDate) {
        filter.invoiceDate = {};
        if (req.query.startDate) {
          const s = new Date(req.query.startDate);
          if (!Number.isNaN(s.getTime())) filter.invoiceDate.$gte = s;
        }
        if (req.query.endDate) {
          const e = new Date(req.query.endDate);
          if (!Number.isNaN(e.getTime())) {
            e.setHours(23, 59, 59, 999);
            filter.invoiceDate.$lte = e;
          }
        }
      }

      const invoices = await resolveInvoiceQuery(InvoiceModel.find(filter));
      return res.status(200).json({ ok: true, invoices });
    } catch (err) {
      return next(err);
    }
  });

  // Single invoice detail with payments
  router.get('/:id', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const invoice = await resolveInvoiceQuery(InvoiceModel.findById(req.params.id), true);
      if (!invoice || invoice.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!canAccessInvoice(invoice, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      let payQuery = PaymentModel.find({ invoiceId: invoice._id, isDeleted: false });
      if (payQuery && typeof payQuery.populate === 'function') {
        payQuery = payQuery.populate('recordedBy', 'name email');
      }
      if (payQuery && typeof payQuery.sort === 'function') {
        payQuery = payQuery.sort({ paymentDate: -1, createdAt: -1 });
      }
      const payments = await payQuery;
      return res.status(200).json({ ok: true, invoice, payments });
    } catch (err) {
      return next(err);
    }
  });

  // Convert an approved/accepted quotation into an invoice
  router.post('/from-quotation/:quotationId', requireRole('accounts'), async (req, res, next) => {
    try {
      const { quotationId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(quotationId)) {
        return res.status(400).json({ ok: false, error: 'Invalid quotation ID' });
      }
      const quotation = await QuotationModel.findById(quotationId);
      if (!quotation || quotation.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Quotation not found' });
      }
      if (!['approved', 'accepted'].includes(quotation.status)) {
        return res.status(400).json({
          ok: false,
          error: 'Only approved or accepted quotations can be converted into an invoice.'
        });
      }

      const invoiceDate = req.body?.invoiceDate ? new Date(req.body.invoiceDate) : new Date();
      if (Number.isNaN(invoiceDate.getTime())) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice date.' });
      }
      let dueDate = null;
      if (req.body?.dueDate) {
        dueDate = new Date(req.body.dueDate);
        if (Number.isNaN(dueDate.getTime())) {
          return res.status(400).json({ ok: false, error: 'Invalid due date.' });
        }
      }

      // Recalculate server-side from quotation line items (never blindly copy unvalidated totals)
      const financials = calculateDocumentFinancials({
        items: quotation.items,
        discountType: quotation.discountType,
        discountValue: quotation.discountValue,
        taxEnabled: quotation.taxEnabled,
        taxLabel: quotation.taxLabel,
        taxRate: quotation.taxRate
      });

      const invoiceNumber = await generateDocumentNumber('INV', {
        CounterModel,
        date: invoiceDate
      });

      const invoice = await InvoiceModel.create({
        invoiceNumber,
        quotationId: quotation._id,
        customerId: quotation.customerId,
        projectId: quotation.projectId || null,
        customerSnapshot: quotation.customerSnapshot,
        invoiceDate,
        dueDate,
        currency: quotation.currency || 'INR',
        ...financials,
        amountReceived: 0,
        outstandingAmount: financials.grandTotal,
        paymentTerms:
          typeof req.body?.paymentTerms === 'string' && req.body.paymentTerms.trim()
            ? req.body.paymentTerms.trim().slice(0, 400)
            : quotation.paymentTerms || '',
        termsAndConditions:
          typeof req.body?.termsAndConditions === 'string'
            ? req.body.termsAndConditions.trim().slice(0, 2000)
            : quotation.termsAndConditions || '',
        notes:
          typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) : quotation.notes || '',
        status: 'draft',
        submissionSource: 'quotation',
        createdBy: req.user.id,
        auditHistory: [
          {
            action: 'converted_from_quotation',
            actorId: req.user.id,
            actorRole: req.user.role,
            note: `Converted from quotation ${quotation.quotationNumber}`
          }
        ]
      });

      quotation.auditHistory.push({
        action: 'converted_to_invoice',
        actorId: req.user.id,
        actorRole: req.user.role,
        note: `Converted to invoice ${invoice.invoiceNumber}`,
        changes: { invoiceId: String(invoice._id), invoiceNumber: invoice.invoiceNumber }
      });
      await quotation.save();

      return res.status(201).json({ ok: true, invoice });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Create independent invoice (manual or voice)
  router.post('/', requireRole('accounts'), async (req, res, next) => {
    try {
      const idempotencyKey =
        typeof (req.headers['idempotency-key'] || req.body?.idempotencyKey) === 'string'
          ? String(req.headers['idempotency-key'] || req.body?.idempotencyKey).trim().slice(0, 100) || null
          : null;
      if (idempotencyKey) {
        const existing = await InvoiceModel.findOne({ createdBy: req.user.id, idempotencyKey });
        if (existing) {
          return res.status(200).json({ ok: true, duplicate: true, invoice: existing });
        }
      }

      const customerId = typeof req.body?.customerId === 'string' ? req.body.customerId.trim() : '';
      if (!customerId || !mongoose.Types.ObjectId.isValid(customerId)) {
        return res.status(400).json({ ok: false, error: 'Please select a valid customer.' });
      }
      const customer = await CustomerModel.findById(customerId);
      if (!customer || customer.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Customer not found.' });
      }

      let projectId = null;
      if (req.body?.projectId) {
        if (!mongoose.Types.ObjectId.isValid(req.body.projectId)) {
          return res.status(400).json({ ok: false, error: 'Invalid projectId.' });
        }
        const project = await ProjectModel.findById(req.body.projectId);
        if (!project) return res.status(404).json({ ok: false, error: 'Project not found.' });
        projectId = project._id || project.id;
      }

      const invoiceDate = req.body?.invoiceDate ? new Date(req.body.invoiceDate) : new Date();
      if (Number.isNaN(invoiceDate.getTime())) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice date.' });
      }
      let dueDate = null;
      if (req.body?.dueDate) {
        dueDate = new Date(req.body.dueDate);
        if (Number.isNaN(dueDate.getTime())) {
          return res.status(400).json({ ok: false, error: 'Invalid due date.' });
        }
      }

      const currency =
        typeof req.body?.currency === 'string' && /^[A-Za-z]{3}$/.test(req.body.currency.trim())
          ? req.body.currency.trim().toUpperCase()
          : 'INR';

      const financials = calculateDocumentFinancials({
        items: req.body?.items,
        discountType: req.body?.discountType,
        discountValue: req.body?.discountValue,
        taxEnabled: req.body?.taxEnabled,
        taxLabel: req.body?.taxLabel,
        taxRate: req.body?.taxRate
      });

      const invoiceNumber = await generateDocumentNumber('INV', {
        CounterModel,
        date: invoiceDate
      });

      const initialStatus = 'draft';
      const invoice = await InvoiceModel.create({
        invoiceNumber,
        customerId: customer._id || customer.id,
        projectId,
        customerSnapshot: buildCustomerSnapshot(customer, req.body?.customerSnapshot),
        invoiceDate,
        dueDate,
        currency,
        ...financials,
        amountReceived: 0,
        outstandingAmount: financials.grandTotal,
        paymentTerms:
          typeof req.body?.paymentTerms === 'string' ? req.body.paymentTerms.trim().slice(0, 400) : '',
        termsAndConditions:
          typeof req.body?.termsAndConditions === 'string'
            ? req.body.termsAndConditions.trim().slice(0, 2000)
            : '',
        notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) : '',
        status: initialStatus,
        submissionSource: req.body?.submissionSource === 'voice' ? 'voice' : 'manual',
        voiceTranscript:
          typeof req.body?.voiceTranscript === 'string' ? req.body.voiceTranscript.trim() : '',
        detectedLanguages: Array.isArray(req.body?.detectedLanguages)
          ? req.body.detectedLanguages.filter((l) => typeof l === 'string').slice(0, 10)
          : [],
        missingFields: Array.isArray(req.body?.missingFields)
          ? req.body.missingFields.filter((m) => typeof m === 'string').slice(0, 20)
          : [],
        idempotencyKey,
        createdBy: req.user.id,
        auditHistory: [
          {
            action: 'created',
            actorId: req.user.id,
            actorRole: req.user.role,
            note: 'Created as draft'
          }
        ]
      });

      return res.status(201).json({ ok: true, invoice });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Update invoice (strictly blocked once officially issued, partially paid, paid, overdue, or cancelled)
  router.put('/:id', requireRole('accounts'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const invoice = await InvoiceModel.findById(req.params.id);
      if (!invoice || invoice.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!canAccessInvoice(invoice, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      if (!['draft', 'rejected'].includes(invoice.status)) {
        return res.status(409).json({
          ok: false,
          error: `Officially issued/finalized invoice ("${invoice.status}") cannot be silently edited. Use the Amend workflow or cancel and reissue.`
        });
      }

      if (typeof req.body?.customerId === 'string' && req.body.customerId !== String(invoice.customerId)) {
        if (!mongoose.Types.ObjectId.isValid(req.body.customerId)) {
          return res.status(400).json({ ok: false, error: 'Invalid customer ID.' });
        }
        const customer = await CustomerModel.findById(req.body.customerId);
        if (!customer || customer.isDeleted || customer.status === 'inactive') {
          return res.status(404).json({ ok: false, error: 'Active customer not found.' });
        }
        invoice.customerId = customer._id || customer.id;
        invoice.customerSnapshot = buildCustomerSnapshot(customer, req.body?.customerSnapshot);
      }

      if (req.body?.items) {
        const financials = calculateDocumentFinancials({
          items: req.body.items,
          discountType: req.body.discountType ?? invoice.discountType,
          discountValue: req.body.discountValue ?? invoice.discountValue,
          taxEnabled: req.body.taxEnabled ?? invoice.taxEnabled,
          taxLabel: req.body.taxLabel ?? invoice.taxLabel,
          taxRate: req.body.taxRate ?? invoice.taxRate
        });
        Object.assign(invoice, financials);
        invoice.outstandingAmount = roundMoney(Math.max(0, financials.grandTotal - (invoice.amountReceived || 0)));
      }
      if (req.body?.invoiceDate) {
        const d = new Date(req.body.invoiceDate);
        if (Number.isNaN(d.getTime())) return res.status(400).json({ ok: false, error: 'Invalid invoice date' });
        invoice.invoiceDate = d;
      }
      if (req.body?.dueDate !== undefined) {
        if (!req.body.dueDate) invoice.dueDate = null;
        else {
          const d = new Date(req.body.dueDate);
          if (Number.isNaN(d.getTime())) return res.status(400).json({ ok: false, error: 'Invalid due date' });
          invoice.dueDate = d;
        }
      }
      if (typeof req.body?.paymentTerms === 'string') {
        invoice.paymentTerms = req.body.paymentTerms.trim().slice(0, 400);
      }
      if (typeof req.body?.termsAndConditions === 'string') {
        invoice.termsAndConditions = req.body.termsAndConditions.trim().slice(0, 2000);
      }
      if (typeof req.body?.notes === 'string') {
        invoice.notes = req.body.notes.trim().slice(0, 1000);
      }
      invoice.generatedDoc = {};
      invoice.templateId = null;
      invoice.templateVersion = null;
      invoice.auditHistory.push({
        action: 'updated',
        actorId: req.user.id,
        actorRole: req.user.role,
        note: 'Invoice updated and totals recalculated'
      });
      await invoice.save();
      return res.status(200).json({ ok: true, invoice });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Authorized amendment workflow for issued invoices (preserves original invoice history)
  router.post('/:id/amend', requireRole('accounts'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const original = await InvoiceModel.findById(req.params.id);
      if (!original || original.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!['issued', 'overdue', 'approved', 'partially_paid'].includes(original.status)) {
        return res.status(400).json({
          ok: false,
          error: 'Only approved, issued, overdue, or partially paid invoices can be amended.'
        });
      }

      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (!reason) {
        return res.status(400).json({ ok: false, error: 'An amendment reason is required.' });
      }

      const invoiceNumber = await generateDocumentNumber('INV', { CounterModel, date: new Date() });
      const financials = calculateDocumentFinancials({
        items: req.body?.items || original.items,
        discountType: req.body?.discountType ?? original.discountType,
        discountValue: req.body?.discountValue ?? original.discountValue,
        taxEnabled: req.body?.taxEnabled ?? original.taxEnabled,
        taxLabel: req.body?.taxLabel ?? original.taxLabel,
        taxRate: req.body?.taxRate ?? original.taxRate
      });

      const amended = await InvoiceModel.create({
        invoiceNumber,
        quotationId: original.quotationId || null,
        amendedFromId: original._id,
        customerId: original.customerId,
        projectId: original.projectId || null,
        customerSnapshot: original.customerSnapshot,
        invoiceDate: new Date(),
        dueDate: original.dueDate,
        currency: original.currency,
        ...financials,
        amountReceived: 0,
        outstandingAmount: financials.grandTotal,
        paymentTerms: original.paymentTerms,
        termsAndConditions: original.termsAndConditions,
        notes: req.body?.notes !== undefined ? String(req.body.notes).trim() : original.notes,
        status: 'draft',
        submissionSource: 'manual',
        createdBy: req.user.id,
        auditHistory: [
          {
            action: 'amended',
            actorId: req.user.id,
            actorRole: req.user.role,
            note: `Amended draft created from ${original.invoiceNumber}: ${reason}`
          }
        ]
      });

      original.auditHistory.push({
        action: 'amended',
        actorId: req.user.id,
        actorRole: req.user.role,
        note: `Amendment draft ${amended.invoiceNumber} created: ${reason}`,
        changes: { amendedInvoiceId: String(amended._id) }
      });
      await original.save();

      return res.status(201).json({ ok: true, invoice: amended, originalInvoice: original });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Status transitions (paid/partially_paid are driven strictly by recorded Payments)
  router.patch('/:id/status', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';
      const cancellationReason =
        typeof req.body?.cancellationReason === 'string'
          ? req.body.cancellationReason.trim().slice(0, 400)
          : '';

      if (['paid', 'partially_paid'].includes(nextStatus)) {
        return res.status(400).json({
          ok: false,
          error: 'Invoices cannot be manually marked paid or partially paid. Record payments to update balance and status.'
        });
      }

      const allowedTargets = {
        draft: ['pending_approval'],
        pending_approval: ['approved', 'rejected'],
        rejected: ['draft'],
        approved: [],
        issued: ['overdue', 'cancelled'],
        partially_paid: ['overdue', 'cancelled'],
        overdue: ['cancelled'],
        paid: [],
        cancelled: []
      };

      const invoice = await InvoiceModel.findById(req.params.id);
      if (!invoice || invoice.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!canAccessInvoice(invoice, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }

      const allowed = allowedTargets[invoice.status] || [];
      if (!allowed.includes(nextStatus)) {
        return res.status(400).json({
          ok: false,
          error: `Cannot transition invoice from "${invoice.status}" to "${nextStatus}".`
        });
      }

      if (
        (req.user.role === 'accounts' && !['pending_approval', 'draft'].includes(nextStatus)) ||
        (req.user.role === 'admin' && !['approved', 'rejected', 'cancelled'].includes(nextStatus))
      ) {
        return res.status(403).json({
          ok: false,
          error: 'This role cannot perform the requested invoice status transition.'
        });
      }
      const rejectionReason =
        typeof req.body?.rejectionReason === 'string'
          ? req.body.rejectionReason.trim().slice(0, 400)
          : '';
      if (nextStatus === 'rejected' && !rejectionReason) {
        return res.status(400).json({ ok: false, error: 'A rejection reason is required.' });
      }
      if (nextStatus === 'cancelled' && !cancellationReason) {
        return res.status(400).json({ ok: false, error: 'A cancellation reason is required.' });
      }

      const prevStatus = invoice.status;
      const latestVersion = (invoice.documentVersions || []).at(-1);
      if (nextStatus === 'pending_approval' && !latestVersion) {
        return res.status(409).json({
          ok: false,
          error: 'Generate an invoice PDF from the active company template before submitting it.'
        });
      }
      if (nextStatus === 'approved') {
        if (
          !latestVersion ||
          latestVersion.format !== 'pdf' ||
          !invoice.templateId ||
          invoice.generatedDoc?.usedFallbackTemplate
        ) {
          return res.status(409).json({
            ok: false,
            error: 'Approval requires a generated PDF from an approved invoice template.'
          });
        }
        invoice.approvedDocumentVersion = latestVersion.version;
        latestVersion.approvedBy = req.user.id;
        latestVersion.approvedAt = new Date();
      }
      invoice.status = nextStatus;
      const now = new Date();
      if (nextStatus === 'pending_approval') {
        invoice.submittedBy = req.user.id;
        invoice.submittedAt = now;
      }
      if (nextStatus === 'approved') {
        invoice.approvedBy = req.user.id;
        invoice.approvedAt = now;
        invoice.reviewedBy = req.user.id;
        invoice.reviewedAt = now;
        invoice.rejectionReason = '';
      } else if (nextStatus === 'rejected') {
        invoice.rejectionReason = rejectionReason;
        invoice.reviewedBy = req.user.id;
        invoice.reviewedAt = now;
        invoice.approvedDocumentVersion = null;
      } else if (nextStatus === 'draft') {
        invoice.rejectionReason = '';
      } else if (nextStatus === 'issued') {
        invoice.issuedAt = now;
      } else if (nextStatus === 'cancelled') {
        invoice.cancellationReason = cancellationReason;
        invoice.cancelledAt = now;
      }

      invoice.auditHistory.push({
        action: nextStatus === 'pending_approval' ? 'submitted' : nextStatus,
        actorId: req.user.id,
        actorRole: req.user.role,
        note:
          nextStatus === 'cancelled'
            ? cancellationReason
            : nextStatus === 'rejected'
              ? rejectionReason
            : note || `Status changed from ${prevStatus} to ${nextStatus}`,
        changes: { fromStatus: prevStatus, toStatus: nextStatus },
        timestamp: now
      });

      await invoice.save();
      return res.status(200).json({ ok: true, invoice });
    } catch (err) {
      return next(err);
    }
  });

  // Record a full or partial payment against an invoice (prevents duplicates & overpayment)
  router.post('/:id/payments', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }

      const amount = roundMoney(req.body?.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ ok: false, error: 'Payment amount must be greater than 0.' });
      }
      const paymentDate = req.body?.paymentDate ? new Date(req.body.paymentDate) : new Date();
      if (Number.isNaN(paymentDate.getTime())) {
        return res.status(400).json({ ok: false, error: 'Invalid payment date.' });
      }
      const paymentMethod = VALID_PAYMENT_METHODS.includes(req.body?.paymentMethod)
        ? req.body.paymentMethod
        : 'Bank Transfer';
      const referenceNumber =
        typeof req.body?.referenceNumber === 'string' ? req.body.referenceNumber.trim().slice(0, 100) : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
      const rawKey = req.headers['idempotency-key'] || req.body?.idempotencyKey || null;
      const idempotencyKey =
        typeof rawKey === 'string' && rawKey.trim() ? rawKey.trim().slice(0, 100) : null;

      const execute = async (session) => {
        let invQuery = InvoiceModel.findById(req.params.id);
        if (session && typeof invQuery?.session === 'function') invQuery = invQuery.session(session);
        const invoice = await invQuery;
        if (!invoice || invoice.isDeleted) {
          throw Object.assign(new Error('Invoice not found'), { statusCode: 404 });
        }
        if (req.user.role !== 'admin') {
          throw Object.assign(new Error('Only administrators can record invoice payments.'), {
            statusCode: 403
          });
        }
        if (!['issued', 'partially_paid', 'overdue'].includes(invoice.status)) {
          throw Object.assign(
            new Error(`Cannot record payments against an invoice in "${invoice.status}" status. Issue the invoice first.`),
            { statusCode: 400 }
          );
        }

        if (idempotencyKey) {
          const dupKey = await PaymentModel.findOne({
            invoiceId: invoice._id,
            idempotencyKey,
            isDeleted: false
          });
          if (dupKey) {
            return { duplicate: true, payment: dupKey, invoice };
          }
        }
        if (referenceNumber) {
          const dupRef = await PaymentModel.findOne({
            invoiceId: invoice._id,
            referenceNumber,
            isDeleted: false
          });
          if (dupRef) {
            throw Object.assign(
              new Error(`Duplicate payment reference "${referenceNumber}" for this invoice.`),
              { statusCode: 409 }
            );
          }
        }

        const existingPayments = await PaymentModel.find({
          invoiceId: invoice._id,
          isDeleted: false
        });
        const currentReceived = roundMoney(
          existingPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
        );
        const currentOutstanding = roundMoney(Math.max(0, Number(invoice.grandTotal) - currentReceived));
        if (amount > currentOutstanding + 0.01) {
          throw Object.assign(
            new Error(
              `Payment amount (${amount}) exceeds outstanding balance (${currentOutstanding}).`
            ),
            { statusCode: 400 }
          );
        }

        const paymentDoc = {
          invoiceId: invoice._id,
          customerId: invoice.customerId,
          projectId: invoice.projectId || null,
          amount,
          currency: invoice.currency || 'INR',
          paymentDate,
          paymentMethod,
          referenceNumber,
          notes,
          idempotencyKey,
          recordedBy: req.user.id
        };

        const payment = session
          ? (await PaymentModel.create([paymentDoc], { session }))[0]
          : await PaymentModel.create(paymentDoc);

        const nextTotalReceived = roundMoney(currentReceived + amount);
        const balanceState = computeInvoiceBalanceState({
          grandTotal: invoice.grandTotal,
          totalReceived: nextTotalReceived,
          currentStatus: invoice.status,
          dueDate: invoice.dueDate
        });

        invoice.amountReceived = balanceState.amountReceived;
        invoice.outstandingAmount = balanceState.outstandingAmount;
        invoice.status = balanceState.status;
        if (balanceState.status === 'paid') {
          invoice.paidAt = paymentDate;
        }
        invoice.auditHistory.push({
          action: balanceState.status === 'paid' ? 'paid' : 'payment_recorded',
          actorId: req.user.id,
          actorRole: req.user.role,
          note: `Recorded ${invoice.currency} ${amount} via ${paymentMethod}${referenceNumber ? ` (Ref: ${referenceNumber})` : ''}. Balance: ${invoice.currency} ${balanceState.outstandingAmount}`,
          changes: {
            paymentAmount: amount,
            totalReceived: balanceState.amountReceived,
            outstandingAmount: balanceState.outstandingAmount,
            status: balanceState.status
          },
          timestamp: new Date()
        });

        if (session) await invoice.save({ session });
        else await invoice.save();

        return { duplicate: false, payment, invoice };
      };

      const canUseTx =
        mongoose.connection?.readyState === 1 &&
        InvoiceModel.db === mongoose.connection &&
        PaymentModel.db === mongoose.connection;

      let result;
      if (canUseTx) {
        const mongoSession = await mongoose.startSession();
        try {
          await mongoSession.withTransaction(async () => {
            result = await execute(mongoSession);
          });
        } finally {
          await mongoSession.endSession();
        }
      } else {
        result = await execute(null);
      }

      return res.status(result.duplicate ? 200 : 201).json({ ok: true, ...result });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({
          ok: false,
          error: 'Duplicate payment reference or idempotency key detected.'
        });
      }
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // List payments for an invoice
  router.get('/:id/payments', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const invoice = await InvoiceModel.findById(req.params.id);
      if (!invoice || invoice.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!canAccessInvoice(invoice, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      let query = PaymentModel.find({ invoiceId: invoice._id, isDeleted: false });
      if (query && typeof query.populate === 'function') {
        query = query.populate('recordedBy', 'name email');
      }
      if (query && typeof query.sort === 'function') {
        query = query.sort({ paymentDate: -1, createdAt: -1 });
      }
      const payments = await query;
      return res.status(200).json({ ok: true, payments });
    } catch (err) {
      return next(err);
    }
  });

  // Generate invoice document from active invoice template (or structured placeholder PDF)
  router.post('/:id/generate', requireRole('accounts'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const invoice = await InvoiceModel.findById(req.params.id);
      if (!invoice || invoice.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!canAccessInvoice(invoice, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      if (!['draft', 'rejected'].includes(invoice.status)) {
        return res.status(409).json({
          ok: false,
          error: `Invoices in "${invoice.status}" status cannot be regenerated.`
        });
      }

      let template = null;
      let templateBuffer = null;
      if (req.body?.templateId && mongoose.Types.ObjectId.isValid(req.body.templateId)) {
        template = await DocumentTemplateModel.findOne({
          _id: req.body.templateId,
          templateType: 'invoice',
          isActive: true,
          isDeleted: false
        });
      } else {
        template = await DocumentTemplateModel.findOne({
          templateType: 'invoice',
          isActive: true,
          isDeleted: false
        });
      }

      if (!template || template.format !== 'pdf') {
        return res.status(409).json({
          ok: false,
          error: 'An active, admin-approved invoice PDF template is required to generate a final document.'
        });
      }

      if (template) {
        const read = await readStoredDocument({
          kind: 'template',
          storageKey: template.storageKey,
          storageDir: templateStorageDir,
          blobClient
        });
        templateBuffer = read.buffer;
      }

      const project = invoice.projectId
        ? await ProjectModel.findById(invoice.projectId).catch(() => null)
        : null;
      const quotation = invoice.quotationId
        ? await QuotationModel.findById(invoice.quotationId).catch(() => null)
        : null;

      const recordObj = invoice.toObject ? invoice.toObject() : { ...invoice };
      recordObj.quotationNumberRef = quotation?.quotationNumber || '';

      const generated = await generateDocumentFromTemplate({
        docType: 'invoice',
        record: recordObj,
        project,
        template,
        templateBuffer
      });

      const stored = await saveStoredDocument({
        kind: 'generated',
        buffer: generated.buffer,
        filename: `${invoice.invoiceNumber}-${Date.now()}${generated.extension}`,
        mimeType: generated.mimeType,
        storageDir: generatedDocsDir,
        blobClient
      });

      invoice.templateId = template ? template._id : null;
      invoice.templateVersion = template ? template.version : null;
      invoice.generatedDoc = {
        storageKey: stored.storageKey,
        filename: generated.filename,
        mimeType: generated.mimeType,
        format: generated.format,
        sizeBytes: generated.buffer.length,
        usedFallbackTemplate: generated.usedFallbackTemplate,
        generatedAt: new Date()
      };
      const version = (invoice.documentVersions || []).length + 1;
      invoice.documentVersions.push({
        version,
        storageKey: stored.storageKey,
        filename: generated.filename,
        mimeType: generated.mimeType,
        format: generated.format,
        sizeBytes: generated.buffer.length,
        generatedBy: req.user.id,
        generatedAt: new Date()
      });
      invoice.auditHistory.push({
        action: 'generated',
        actorId: req.user.id,
        actorRole: req.user.role,
        note: template
          ? `Generated from template ${template.code} v${template.version} (${template.format.toUpperCase()})`
          : 'Generated using built-in placeholder PDF (no active company template uploaded)'
      });
      await invoice.save();

      return res.status(200).json({ ok: true, invoice });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  router.post('/:id/send', requireRole('admin'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const invoice = await InvoiceModel.findById(req.params.id);
      if (!invoice || invoice.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!['approved', 'issued'].includes(invoice.status) || !invoice.approvedDocumentVersion) {
        return res.status(409).json({
          ok: false,
          error: 'Only an approved invoice version can be sent to a customer.'
        });
      }
      const approvedDocument = (invoice.documentVersions || []).find(
        (version) => version.version === invoice.approvedDocumentVersion
      );
      if (
        !approvedDocument ||
        approvedDocument.format !== 'pdf' ||
        !String(approvedDocument.mimeType).toLowerCase().includes('pdf')
      ) {
        return res.status(409).json({ ok: false, error: 'The approved invoice PDF is unavailable.' });
      }

      const recipient = normalizeEmail(req.body?.recipient);
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!isValidEmail(recipient)) {
        return res.status(400).json({ ok: false, error: 'A valid customer email address is required.' });
      }
      if (!subject || subject.length > 200 || /[\r\n]/.test(subject)) {
        return res.status(400).json({ ok: false, error: 'A valid email subject is required.' });
      }
      if (message.length > 10000) {
        return res.status(400).json({ ok: false, error: 'Email message must be 10,000 characters or fewer.' });
      }

      const { buffer } = await readStoredDocument({
        kind: 'generated',
        storageKey: approvedDocument.storageKey,
        storageDir: generatedDocsDir,
        blobClient
      });
      let result;
      try {
        result = await emailSender({
          to: recipient,
          subject,
          text: message,
          attachments: [
            {
              filename: sanitizeDocumentFilename(approvedDocument.filename),
              content: buffer,
              contentType: 'application/pdf'
            }
          ]
        });
      } catch (error) {
        if (error?.errorCode === 'EMAIL_NOT_CONFIGURED') {
          return res.status(503).json({
            ok: false,
            errorCode: error.errorCode,
            error: error.message
          });
        }
        return res.status(502).json({
          ok: false,
          errorCode: 'EMAIL_DELIVERY_FAILED',
          error: 'Email delivery failed. Verify the SMTP settings and retry.'
        });
      }

      const deliveredAt = new Date();
      invoice.deliveryHistory.push({
        status: 'sent',
        recipient,
        senderId: req.user.id,
        subject,
        message,
        documentVersion: approvedDocument.version,
        providerMessageId: String(result?.messageId || ''),
        deliveredAt
      });
      if (invoice.status === 'approved') {
        invoice.status = 'issued';
        invoice.issuedAt = deliveredAt;
      }
      invoice.auditHistory.push({
        action: 'sent',
        actorId: req.user.id,
        actorRole: 'admin',
        note: `Approved invoice PDF delivered to ${recipient}`,
        changes: { recipient, documentVersion: approvedDocument.version },
        timestamp: deliveredAt
      });
      await invoice.save();
      return res.status(200).json({ ok: true, invoice });
    } catch (err) {
      return next(err);
    }
  });

  // Authenticated download/preview of generated invoice document
  router.get('/:id/document', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice ID' });
      }
      const invoice = await InvoiceModel.findById(req.params.id);
      if (!invoice || invoice.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Invoice not found' });
      }
      if (!canAccessInvoice(invoice, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      if (!invoice.generatedDoc?.storageKey) {
        return res.status(404).json({ ok: false, error: 'No generated document available yet. Generate the invoice first.' });
      }
      const isInlinePreview = req.query.inline === 'true';
      if (
        isInlinePreview &&
        req.user.role === 'accounts' &&
        ['approved', 'issued', 'partially_paid', 'paid', 'overdue'].includes(invoice.status)
      ) {
        return res.status(403).json({
          ok: false,
          error: 'Accounts users may preview drafts and submitted documents only.'
        });
      }
      let document = invoice.generatedDoc;
      if (!isInlinePreview) {
        if (
          req.user.role !== 'admin' ||
          !['approved', 'issued', 'partially_paid', 'paid', 'overdue'].includes(invoice.status) ||
          !invoice.approvedDocumentVersion
        ) {
          return res.status(403).json({
            ok: false,
            error: 'Only administrators may download an approved invoice PDF.'
          });
        }
        document = (invoice.documentVersions || []).find(
          (version) => version.version === invoice.approvedDocumentVersion
        );
        if (!document) {
          return res.status(404).json({ ok: false, error: 'Approved invoice PDF version is unavailable.' });
        }
      }

      const { buffer } = await readStoredDocument({
        kind: 'generated',
        storageKey: document.storageKey,
        storageDir: generatedDocsDir,
        blobClient
      });

      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, no-store');
      res.type(document.mimeType || 'application/octet-stream');
      res.set(
        'Content-Disposition',
        `${isInlinePreview ? 'inline' : 'attachment'}; filename="${sanitizeDocumentFilename(document.filename)}"`
      );
      return res.status(200).send(buffer);
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.name === 'BlobNotFoundError') {
        return res.status(404).json({ ok: false, error: 'Generated invoice file not found in storage' });
      }
      return next(err);
    }
  });

  return router;
}
