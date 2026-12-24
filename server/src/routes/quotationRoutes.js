import express from 'express';
import mongoose from 'mongoose';
import { Quotation } from '../models/Quotation.js';
import { Customer } from '../models/Customer.js';
import { Project } from '../models/Project.js';
import { DocumentTemplate } from '../models/DocumentTemplate.js';
import { Counter } from '../models/Counter.js';
import { calculateDocumentFinancials } from '../services/financialCalcService.js';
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

const QUOTATION_STATUS_TRANSITIONS = {
  draft: ['pending_approval'],
  pending_approval: ['approved', 'rejected'],
  approved: ['accepted', 'expired'],
  sent: ['accepted', 'expired'],
  accepted: ['expired'],
  rejected: ['draft'],
  expired: []
};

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

function canAccessQuotation(quotation, user) {
  if (['admin', 'accounts'].includes(user.role)) return true;
  const creatorId =
    quotation.createdBy && typeof quotation.createdBy === 'object' && quotation.createdBy._id
      ? String(quotation.createdBy._id)
      : String(quotation.createdBy);
  return creatorId === String(user.id);
}

async function resolveQuotationQuery(query, single = false) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('customerId', 'name code contactPerson email phone address gstNumber')
      .populate('projectId', 'name code status budget')
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email');
  }
  if (!single && current && typeof current.sort === 'function') {
    current = current.sort({ createdAt: -1 });
  }
  return await current;
}

export function createQuotationRouter({
  QuotationModel = Quotation,
  CustomerModel = Customer,
  ProjectModel = Project,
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

  // Voice-to-Quotation extraction (never invents missing values; deletes temp audio right after extraction)
  router.post('/extract-voice', requireRole('accounts'), audioUploadMiddleware, async (req, res, next) => {
    const file = req.file;
    let tempPath = file?.path || '';
    const cleanup = async () => {
      if (tempPath) {
        await deleteTempAudioFile(tempPath, { blobClient }).catch(() => {});
      }
    };

    try {
      if (!file) {
        return res.status(400).json({ ok: false, error: 'Please record or upload an audio file.' });
      }
      if (!file.size || file.size <= 0) {
        await cleanup();
        return res.status(400).json({ ok: false, error: 'The uploaded audio file is empty.' });
      }
      if (typeof geminiService?.extractQuotationFromAudio !== 'function') {
        await cleanup();
        return res.status(503).json({ ok: false, error: 'Voice quotation extraction service is unavailable.' });
      }

      const mimeType =
        normalizeAudioMimeType(file.mimetype, file.originalname) || file.mimetype;
      let audioBuffer = file.buffer;
      if (!audioBuffer && tempPath) {
        audioBuffer = await readTempAudioBuffer(tempPath, { blobClient });
      } else if (!tempPath && audioBuffer) {
        // Store temporarily only when needed; clean up immediately after extraction
        tempPath = await saveTempAudioBuffer({
          buffer: audioBuffer,
          mimeType,
          originalName: file.originalname,
          uploadDir: audioUploadDir,
          blobClient
        });
      }

      const extracted = await geminiService.extractQuotationFromAudio({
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
        error: err.message || 'Failed to extract quotation from audio'
      });
    }
  });

  // List quotations with filters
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
      if (req.query.startDate || req.query.endDate) {
        filter.quotationDate = {};
        if (req.query.startDate) {
          const s = new Date(req.query.startDate);
          if (!Number.isNaN(s.getTime())) filter.quotationDate.$gte = s;
        }
        if (req.query.endDate) {
          const e = new Date(req.query.endDate);
          if (!Number.isNaN(e.getTime())) {
            e.setHours(23, 59, 59, 999);
            filter.quotationDate.$lte = e;
          }
        }
      }

      const quotations = await resolveQuotationQuery(QuotationModel.find(filter));
      return res.status(200).json({ ok: true, quotations });
    } catch (err) {
      return next(err);
    }
  });

  // Single quotation detail
  router.get('/:id', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid quotation ID' });
      }
      const quotation = await resolveQuotationQuery(QuotationModel.findById(req.params.id), true);
      if (!quotation || quotation.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Quotation not found' });
      }
      if (!canAccessQuotation(quotation, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      return res.status(200).json({ ok: true, quotation });
    } catch (err) {
      return next(err);
    }
  });

  // Create quotation (server calculates all totals; never trusts client/AI totals)
  router.post('/', requireRole('accounts'), async (req, res, next) => {
    try {
      const idempotencyKey =
        typeof (req.headers['idempotency-key'] || req.body?.idempotencyKey) === 'string'
          ? String(req.headers['idempotency-key'] || req.body?.idempotencyKey).trim().slice(0, 100) || null
          : null;

      if (idempotencyKey) {
        const existing = await QuotationModel.findOne({ createdBy: req.user.id, idempotencyKey });
        if (existing) {
          return res.status(200).json({ ok: true, duplicate: true, quotation: existing });
        }
      }

      const customerId = typeof req.body?.customerId === 'string' ? req.body.customerId.trim() : '';
      let customer = null;
      if (customerId) {
        if (!mongoose.Types.ObjectId.isValid(customerId)) {
          return res.status(400).json({ ok: false, error: 'Please select a valid customer.' });
        }
        customer = await CustomerModel.findById(customerId);
        if (!customer || customer.isDeleted) {
          return res.status(404).json({ ok: false, error: 'Customer not found.' });
        }
      } else if (!req.body?.customerSnapshot?.name || !String(req.body.customerSnapshot.name).trim()) {
        return res.status(400).json({ ok: false, error: 'Customer name or customer selection is required.' });
      }

      let projectId = null;
      if (req.body?.projectId) {
        if (!mongoose.Types.ObjectId.isValid(req.body.projectId)) {
          return res.status(400).json({ ok: false, error: 'Invalid projectId.' });
        }
        const project = await ProjectModel.findById(req.body.projectId);
        if (!project) {
          return res.status(404).json({ ok: false, error: 'Selected project not found.' });
        }
        projectId = project._id || project.id;
      }

      const quotationDate = req.body?.quotationDate ? new Date(req.body.quotationDate) : new Date();
      if (Number.isNaN(quotationDate.getTime())) {
        return res.status(400).json({ ok: false, error: 'Invalid quotation date.' });
      }
      let validUntil = null;
      if (req.body?.validUntil) {
        validUntil = new Date(req.body.validUntil);
        if (Number.isNaN(validUntil.getTime())) {
          return res.status(400).json({ ok: false, error: 'Invalid quotation validity date.' });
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
        taxRate: req.body?.taxRate,
        taxTreatment: req.body?.taxTreatment,
        currency
      });

      const rawQuoteNum =
        typeof req.body?.quotationNumber === 'string' ? req.body.quotationNumber.trim().slice(0, 60) : '';
      const quotationNumber =
        rawQuoteNum ||
        (await generateDocumentNumber('QTN', {
          CounterModel,
          date: quotationDate
        }));

      const initialStatus = 'draft';

      const quotation = await QuotationModel.create({
        quotationNumber,
        customerId: customer ? (customer._id || customer.id) : null,
        projectId,
        customerSnapshot: buildCustomerSnapshot(customer, req.body?.customerSnapshot),
        placeOfSupply:
          typeof req.body?.placeOfSupply === 'string' ? req.body.placeOfSupply.trim().slice(0, 100) : '',
        quotationDate,
        validUntil,
        currency,
        ...financials,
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
            note:
              'Created as draft'
          }
        ]
      });

      return res.status(201).json({ ok: true, quotation });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Update quotation (only editable while draft or rejected; prevents silent alteration of approved/sent/accepted)
  router.put('/:id', requireRole('accounts'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid quotation ID' });
      }
      const quotation = await QuotationModel.findById(req.params.id);
      if (!quotation || quotation.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Quotation not found' });
      }
      if (!canAccessQuotation(quotation, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      if (!['draft', 'rejected'].includes(quotation.status)) {
        return res.status(409).json({
          ok: false,
          error: `Quotations in "${quotation.status}" status cannot be edited directly.`
        });
      }
      if (['accepted', 'sent'].includes(quotation.status)) {
        return res.status(409).json({
          ok: false,
          error: `Cannot overwrite a "${quotation.status}" quotation. Move back to draft or create a new quotation.`
        });
      }

      if (req.body?.items) {
        const financials = calculateDocumentFinancials({
          items: req.body.items,
          discountType: req.body.discountType ?? quotation.discountType,
          discountValue: req.body.discountValue ?? quotation.discountValue,
          taxEnabled: req.body.taxEnabled ?? quotation.taxEnabled,
          taxLabel: req.body.taxLabel ?? quotation.taxLabel,
          taxRate: req.body.taxRate ?? quotation.taxRate,
          taxTreatment: req.body.taxTreatment ?? quotation.taxTreatment,
          currency: quotation.currency
        });
        Object.assign(quotation, financials);
      }

      if (typeof req.body?.quotationNumber === 'string' && req.body.quotationNumber.trim()) {
        quotation.quotationNumber = req.body.quotationNumber.trim().slice(0, 60);
      }
      if (typeof req.body?.placeOfSupply === 'string') {
        quotation.placeOfSupply = req.body.placeOfSupply.trim().slice(0, 100);
      }
      if (req.body?.quotationDate) {
        const d = new Date(req.body.quotationDate);
        if (Number.isNaN(d.getTime())) {
          return res.status(400).json({ ok: false, error: 'Invalid quotation date' });
        }
        quotation.quotationDate = d;
      }
      if (req.body?.validUntil !== undefined) {
        if (!req.body.validUntil) {
          quotation.validUntil = null;
        } else {
          const v = new Date(req.body.validUntil);
          if (Number.isNaN(v.getTime())) {
            return res.status(400).json({ ok: false, error: 'Invalid validUntil date' });
          }
          quotation.validUntil = v;
        }
      }
      if (req.body?.customerSnapshot && typeof req.body.customerSnapshot === 'object') {
        quotation.customerSnapshot = buildCustomerSnapshot(
          quotation.customerSnapshot,
          req.body.customerSnapshot
        );
      }
      if (typeof req.body?.paymentTerms === 'string') {
        quotation.paymentTerms = req.body.paymentTerms.trim().slice(0, 400);
      }
      if (typeof req.body?.termsAndConditions === 'string') {
        quotation.termsAndConditions = req.body.termsAndConditions.trim().slice(0, 2000);
      }
      if (typeof req.body?.notes === 'string') {
        quotation.notes = req.body.notes.trim().slice(0, 1000);
      }

      quotation.generatedDoc = {};
      quotation.templateId = null;
      quotation.templateVersion = null;
      quotation.auditHistory.push({
        action: 'updated',
        actorId: req.user.id,
        actorRole: req.user.role,
        note: 'Quotation updated and totals recalculated'
      });
      await quotation.save();

      return res.status(200).json({ ok: true, quotation });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Status transition workflow
  router.patch('/:id/status', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid quotation ID' });
      }
      const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';
      const rejectionReason =
        typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim().slice(0, 400) : '';

      const quotation = await QuotationModel.findById(req.params.id);
      if (!quotation || quotation.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Quotation not found' });
      }
      if (!canAccessQuotation(quotation, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }

      const allowed = QUOTATION_STATUS_TRANSITIONS[quotation.status] || [];
      if (!allowed.includes(nextStatus)) {
        return res.status(400).json({
          ok: false,
          error: `Cannot transition quotation from "${quotation.status}" to "${nextStatus}".`
        });
      }

      if (
        (req.user.role === 'accounts' && !['draft', 'pending_approval'].includes(nextStatus)) ||
        (req.user.role === 'admin' && !['approved', 'rejected', 'accepted', 'expired'].includes(nextStatus))
      ) {
        return res.status(403).json({
          ok: false,
          error: 'This role cannot perform the requested quotation status transition.'
        });
      }
      if (nextStatus === 'rejected' && !rejectionReason) {
        return res.status(400).json({
          ok: false,
          error: 'A rejection reason is required.'
        });
      }

      const prevStatus = quotation.status;
      const latestVersion = (quotation.documentVersions || []).at(-1);
      if (nextStatus === 'pending_approval' && !latestVersion) {
        return res.status(409).json({
          ok: false,
          error: 'Generate a quotation PDF from the active company template before submitting it.'
        });
      }
      if (nextStatus === 'approved') {
        if (
          !latestVersion ||
          latestVersion.format !== 'pdf' ||
          !quotation.templateId ||
          quotation.generatedDoc?.usedFallbackTemplate
        ) {
          return res.status(409).json({
            ok: false,
            error: 'Approval requires a generated PDF from an approved quotation template.'
          });
        }
        quotation.approvedDocumentVersion = latestVersion.version;
        latestVersion.approvedBy = req.user.id;
        latestVersion.approvedAt = new Date();
      }
      quotation.status = nextStatus;
      const now = new Date();
      if (nextStatus === 'pending_approval') {
        quotation.submittedBy = req.user.id;
        quotation.submittedAt = now;
      }
      if (nextStatus === 'approved') {
        quotation.approvedBy = req.user.id;
        quotation.approvedAt = now;
        quotation.reviewedBy = req.user.id;
        quotation.reviewedAt = now;
        quotation.rejectionReason = '';
      } else if (nextStatus === 'rejected') {
        quotation.rejectionReason = rejectionReason;
        quotation.reviewedBy = req.user.id;
        quotation.reviewedAt = now;
        quotation.approvedDocumentVersion = null;
      } else if (nextStatus === 'draft') {
        quotation.rejectionReason = '';
      } else if (nextStatus === 'sent') {
        quotation.sentAt = now;
      } else if (nextStatus === 'accepted') {
        quotation.acceptedAt = now;
      }

      const auditActionMap = {
        pending_approval: 'submitted',
        approved: 'approved',
        rejected: 'rejected',
        sent: 'sent',
        accepted: 'accepted',
        expired: 'expired',
        draft: 'updated'
      };

      quotation.auditHistory.push({
        action: auditActionMap[nextStatus] || 'updated',
        actorId: req.user.id,
        actorRole: req.user.role,
        note: nextStatus === 'rejected' ? rejectionReason : note || `Status changed to ${nextStatus}`,
        changes: { fromStatus: prevStatus, toStatus: nextStatus },
        timestamp: now
      });

      await quotation.save();
      return res.status(200).json({ ok: true, quotation });
    } catch (err) {
      return next(err);
    }
  });

  // Generate a versioned quotation PDF from the active company template.
  router.post('/:id/generate', requireRole('accounts'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid quotation ID' });
      }
      const quotation = await QuotationModel.findById(req.params.id);
      if (!quotation || quotation.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Quotation not found' });
      }
      if (!canAccessQuotation(quotation, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      if (!['draft', 'rejected'].includes(quotation.status)) {
        return res.status(409).json({
          ok: false,
          error: `Quotations in "${quotation.status}" status cannot be regenerated.`
        });
      }

      let template = null;
      let templateBuffer = null;

      if (req.body?.templateId && mongoose.Types.ObjectId.isValid(req.body.templateId)) {
        template = await DocumentTemplateModel.findOne({
          _id: req.body.templateId,
          templateType: 'quotation',
          isActive: true,
          isDeleted: false
        });
      } else {
        template = await DocumentTemplateModel.findOne({
          templateType: 'quotation',
          isActive: true,
          isDeleted: false
        });
      }

      if (!template || template.format !== 'pdf') {
        return res.status(409).json({
          ok: false,
          error: 'An active, admin-approved quotation PDF template is required to generate a final document.'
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

      const project = quotation.projectId
        ? await ProjectModel.findById(quotation.projectId).catch(() => null)
        : null;

      const generated = await generateDocumentFromTemplate({
        docType: 'quotation',
        record: quotation.toObject ? quotation.toObject() : quotation,
        project,
        template,
        templateBuffer
      });

      const stored = await saveStoredDocument({
        kind: 'generated',
        buffer: generated.buffer,
        filename: `${quotation.quotationNumber}-${Date.now()}${generated.extension}`,
        mimeType: generated.mimeType,
        storageDir: generatedDocsDir,
        blobClient
      });

      quotation.templateId = template ? template._id : null;
      quotation.templateVersion = template ? template.version : null;
      quotation.generatedDoc = {
        storageKey: stored.storageKey,
        filename: generated.filename,
        mimeType: generated.mimeType,
        format: generated.format,
        sizeBytes: generated.buffer.length,
        usedFallbackTemplate: generated.usedFallbackTemplate,
        generatedAt: new Date()
      };
      const version = (quotation.documentVersions || []).length + 1;
      quotation.documentVersions.push({
        version,
        storageKey: stored.storageKey,
        filename: generated.filename,
        mimeType: generated.mimeType,
        format: generated.format,
        sizeBytes: generated.buffer.length,
        generatedBy: req.user.id,
        generatedAt: new Date()
      });
      quotation.auditHistory.push({
        action: 'generated',
        actorId: req.user.id,
        actorRole: req.user.role,
        note: template
          ? `Generated from template ${template.code} v${template.version} (${template.format.toUpperCase()})`
          : 'Generated using built-in placeholder PDF (no active company template uploaded)'
      });
      await quotation.save();

      return res.status(200).json({ ok: true, quotation });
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
        return res.status(400).json({ ok: false, error: 'Invalid quotation ID' });
      }
      const quotation = await QuotationModel.findById(req.params.id);
      if (!quotation || quotation.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Quotation not found' });
      }
      if (!['approved', 'sent'].includes(quotation.status) || !quotation.approvedDocumentVersion) {
        return res.status(409).json({
          ok: false,
          error: 'Only an approved quotation version can be sent to a customer.'
        });
      }
      const approvedDocument = (quotation.documentVersions || []).find(
        (version) => version.version === quotation.approvedDocumentVersion
      );
      if (
        !approvedDocument ||
        approvedDocument.format !== 'pdf' ||
        !String(approvedDocument.mimeType).toLowerCase().includes('pdf')
      ) {
        return res.status(409).json({ ok: false, error: 'The approved quotation PDF is unavailable.' });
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
      quotation.deliveryHistory.push({
        status: 'sent',
        recipient,
        senderId: req.user.id,
        subject,
        message,
        documentVersion: approvedDocument.version,
        providerMessageId: String(result?.messageId || ''),
        deliveredAt
      });
      if (quotation.status === 'approved') {
        quotation.status = 'sent';
        quotation.sentAt = deliveredAt;
      }
      quotation.auditHistory.push({
        action: 'sent',
        actorId: req.user.id,
        actorRole: 'admin',
        note: `Approved quotation PDF delivered to ${recipient}`,
        changes: { recipient, documentVersion: approvedDocument.version },
        timestamp: deliveredAt
      });
      await quotation.save();
      return res.status(200).json({ ok: true, quotation });
    } catch (err) {
      return next(err);
    }
  });

  // Authenticated download/preview of generated quotation document
  router.get('/:id/document', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid quotation ID' });
      }
      const quotation = await QuotationModel.findById(req.params.id);
      if (!quotation || quotation.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Quotation not found' });
      }
      if (!canAccessQuotation(quotation, req.user)) {
        return res.status(403).json({ ok: false, error: 'Forbidden: access denied' });
      }
      if (!quotation.generatedDoc?.storageKey) {
        return res.status(404).json({ ok: false, error: 'No generated document available yet. Generate the quotation first.' });
      }
      const isInlinePreview = req.query.inline === 'true';
      if (
        isInlinePreview &&
        req.user.role === 'accounts' &&
        ['approved', 'sent', 'accepted'].includes(quotation.status)
      ) {
        return res.status(403).json({
          ok: false,
          error: 'Accounts users may preview drafts and submitted documents only.'
        });
      }
      let document = quotation.generatedDoc;
      if (!isInlinePreview) {
        if (
          req.user.role !== 'admin' ||
          !['approved', 'sent', 'accepted'].includes(quotation.status) ||
          !quotation.approvedDocumentVersion
        ) {
          return res.status(403).json({
            ok: false,
            error: 'Only administrators may download an approved quotation PDF.'
          });
        }
        document = (quotation.documentVersions || []).find(
          (version) => version.version === quotation.approvedDocumentVersion
        );
        if (!document) {
          return res.status(404).json({ ok: false, error: 'Approved quotation PDF version is unavailable.' });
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
        return res.status(404).json({ ok: false, error: 'Generated quotation file not found in storage' });
      }
      return next(err);
    }
  });

  return router;
}
