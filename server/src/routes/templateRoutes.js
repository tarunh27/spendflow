import express from 'express';
import mongoose from 'mongoose';
import { DocumentTemplate } from '../models/DocumentTemplate.js';
import {
  buildStorageKey,
  deleteStoredDocument,
  detectTemplateFormat,
  hasValidTemplateSignature,
  readStoredDocument,
  sanitizeDocumentFilename,
  saveStoredDocument
} from '../services/documentStorage.js';
import {
  inspectTemplateBuffer,
  STANDARD_TEMPLATE_PLACEHOLDERS
} from '../services/templateEngine.js';

function parseJsonField(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Invalid JSON in template configuration field'), {
      statusCode: 400
    });
  }
}

function sanitizeFieldMappings(rawMappings) {
  if (!Array.isArray(rawMappings)) return [];
  return rawMappings
    .filter((m) => m && typeof m.key === 'string' && m.key.trim())
    .map((m) => ({
      key: m.key.trim().slice(0, 60),
      label: typeof m.label === 'string' ? m.label.trim().slice(0, 80) : '',
      page: Math.max(0, Number(m.page) || 0),
      x: Number(m.x) || 40,
      y: Number(m.y) || 700,
      fontSize: Math.min(48, Math.max(6, Number(m.fontSize) || 10)),
      maxWidth: Math.max(0, Number(m.maxWidth) || 0),
      align: ['left', 'center', 'right'].includes(m.align) ? m.align : 'left',
      bold: Boolean(m.bold)
    }));
}

export function createTemplateRouter({
  DocumentTemplateModel = DocumentTemplate,
  templateUploadMiddleware,
  templateStorageDir,
  blobClient,
  requireAuth,
  requireRole
}) {
  const router = express.Router();
  router.use(requireAuth);

  // Reference list of available placeholder tokens
  router.get('/placeholders', (_req, res) => {
    res.status(200).json({
      ok: true,
      placeholders: STANDARD_TEMPLATE_PLACEHOLDERS
    });
  });

  // List templates (admin sees all versions; employees can read active metadata)
  router.get('/', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };
      if (req.query.templateType && ['quotation', 'invoice'].includes(req.query.templateType)) {
        filter.templateType = req.query.templateType;
      }
      if (req.user.role === 'accounts') {
        filter.$or = [{ isActive: true }, { uploadedBy: req.user.id }];
      } else if (req.query.activeOnly === 'true' || req.user.role === 'employee') {
        filter.isActive = true;
      }

      let query = DocumentTemplateModel.find(filter);
      if (query && typeof query.populate === 'function') {
        query = query.populate('uploadedBy', 'name email');
      }
      if (query && typeof query.sort === 'function') {
        query = query.sort({ templateType: 1, code: 1, version: -1 });
      }
      const templates = await query;
      return res.status(200).json({ ok: true, templates });
    } catch (err) {
      return next(err);
    }
  });

  // Get active template for a document type
  router.get('/active/:templateType', async (req, res, next) => {
    try {
      const { templateType } = req.params;
      if (!['quotation', 'invoice'].includes(templateType)) {
        return res.status(400).json({ ok: false, error: 'templateType must be quotation or invoice' });
      }
      const template = await DocumentTemplateModel.findOne({
        templateType,
        isActive: true,
        isDeleted: false
      });
      return res.status(200).json({ ok: true, template: template || null });
    } catch (err) {
      return next(err);
    }
  });

  // Authenticated download of original template file (admin only)
  router.get('/:id/file', requireRole('admin'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid template ID' });
      }
      const template = await DocumentTemplateModel.findById(req.params.id);
      if (!template || template.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Template not found' });
      }
      const { buffer } = await readStoredDocument({
        kind: 'template',
        storageKey: template.storageKey,
        storageDir: templateStorageDir,
        blobClient
      });
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, no-store');
      res.type(template.mimeType || 'application/octet-stream');
      res.set(
        'Content-Disposition',
        `attachment; filename="${sanitizeDocumentFilename(template.originalFilename)}"`
      );
      return res.status(200).send(buffer);
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.name === 'BlobNotFoundError') {
        return res.status(404).json({ ok: false, error: 'Template file not found in storage' });
      }
      return next(err);
    }
  });

  // Upload a new template or new version of an existing code (admin only)
  router.post('/', requireRole('admin', 'accounts'), templateUploadMiddleware, async (req, res, next) => {
    let savedStorageKey = '';
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ ok: false, error: 'Please upload a template file.' });
      }

      const templateType =
        typeof req.body?.templateType === 'string' ? req.body.templateType.trim().toLowerCase() : '';
      if (!['quotation', 'invoice'].includes(templateType)) {
        return res.status(400).json({ ok: false, error: 'Template type must be quotation or invoice.' });
      }
      if (req.user.role === 'accounts' && templateType !== 'quotation') {
        return res.status(403).json({
          ok: false,
          error: 'Accounts users may upload quotation templates only.'
        });
      }

      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const code =
        typeof req.body?.code === 'string'
          ? req.body.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-')
          : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';
      const setActive =
        req.user.role === 'admin' &&
        (req.body?.isActive === 'true' || req.body?.isActive === true);

      if (!name || !code) {
        return res.status(400).json({ ok: false, error: 'Template name and code are required.' });
      }

      const detected = detectTemplateFormat(file.mimetype, file.originalname);
      if (!detected) {
        return res.status(400).json({
          ok: false,
          error: 'Unsupported template format. Use PDF, DOCX, HTML, PNG, or JPG.'
        });
      }

      if (!hasValidTemplateSignature(file.buffer, detected.format)) {
        return res.status(400).json({
          ok: false,
          error: 'Uploaded file contents do not match the declared template format.'
        });
      }

      const inspected = await inspectTemplateBuffer({
        buffer: file.buffer,
        format: detected.format
      });

      const customMappings = sanitizeFieldMappings(parseJsonField(req.body?.fieldMappings, []));
      const customPlaceholdersRaw = parseJsonField(req.body?.placeholders, []);
      const combinedPlaceholders = new Set([
        ...inspected.placeholders,
        ...(Array.isArray(customPlaceholdersRaw)
          ? customPlaceholdersRaw.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim())
          : []),
        ...customMappings.map((m) => m.key)
      ]);

      // Determine next version for (templateType, code)
      const existingVersions = await DocumentTemplateModel.find({ templateType, code });
      const maxVersion = existingVersions.reduce(
        (max, t) => Math.max(max, Number(t.version) || 0),
        0
      );
      const nextVersion = maxVersion + 1;

      const storageFilename = buildStorageKey(`${templateType}-${code}-v${nextVersion}`, detected.extension);
      const stored = await saveStoredDocument({
        kind: 'template',
        buffer: file.buffer,
        filename: storageFilename,
        mimeType: detected.mimeType,
        storageDir: templateStorageDir,
        blobClient
      });
      savedStorageKey = stored.storageKey;

      if (setActive && typeof DocumentTemplateModel.updateMany === 'function') {
        await DocumentTemplateModel.updateMany(
          { templateType, isActive: true, isDeleted: false },
          { $set: { isActive: false } }
        );
      }

      const template = await DocumentTemplateModel.create({
        templateType,
        name,
        code,
        version: nextVersion,
        format: detected.format,
        originalFilename: sanitizeDocumentFilename(file.originalname),
        storageKey: stored.storageKey,
        mimeType: detected.mimeType,
        fileSizeBytes: file.size,
        isActive: setActive,
        placeholders: [...combinedPlaceholders],
        fieldMappings: customMappings,
        hasAcroForm: inspected.hasAcroForm,
        description,
        uploadedBy: req.user.id,
        auditHistory: [
          {
            action: nextVersion > 1 ? 'replaced' : 'uploaded',
            actorId: req.user.id,
            actorRole: req.user.role,
            note: `Uploaded version ${nextVersion} (${detected.format.toUpperCase()})`
          }
        ]
      });

      return res.status(201).json({ ok: true, template });
    } catch (err) {
      if (savedStorageKey) {
        await deleteStoredDocument({
          kind: 'template',
          storageKey: savedStorageKey,
          storageDir: templateStorageDir,
          blobClient
        }).catch(() => {});
      }
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Update metadata / field mappings (admin only)
  router.patch('/:id', requireRole('admin'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid template ID' });
      }
      const template = await DocumentTemplateModel.findById(req.params.id);
      if (!template || template.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Template not found' });
      }

      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        template.name = req.body.name.trim().slice(0, 120);
      }
      if (typeof req.body?.description === 'string') {
        template.description = req.body.description.trim().slice(0, 300);
      }
      if (Array.isArray(req.body?.fieldMappings)) {
        template.fieldMappings = sanitizeFieldMappings(req.body.fieldMappings);
        const set = new Set([...(template.placeholders || []), ...template.fieldMappings.map((m) => m.key)]);
        template.placeholders = [...set];
      }
      template.auditHistory.push({
        action: 'updated',
        actorId: req.user.id,
        actorRole: 'admin',
        note: 'Updated template metadata / field mappings'
      });
      await template.save();

      return res.status(200).json({ ok: true, template });
    } catch (err) {
      return next(err);
    }
  });

  // Activate or deactivate a template (only one active per templateType)
  router.patch('/:id/status', requireRole('admin'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid template ID' });
      }
      const template = await DocumentTemplateModel.findById(req.params.id);
      if (!template || template.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Template not found' });
      }

      const nextActive = Boolean(req.body?.isActive);
      if (nextActive && typeof DocumentTemplateModel.updateMany === 'function') {
        await DocumentTemplateModel.updateMany(
          {
            templateType: template.templateType,
            _id: { $ne: template._id },
            isActive: true,
            isDeleted: false
          },
          { $set: { isActive: false } }
        );
      }

      template.isActive = nextActive;
      template.auditHistory.push({
        action: nextActive ? 'activated' : 'deactivated',
        actorId: req.user.id,
        actorRole: 'admin',
        note: nextActive
          ? `Set as active ${template.templateType} template`
          : `Deactivated ${template.templateType} template`
      });
      await template.save();

      return res.status(200).json({ ok: true, template });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
