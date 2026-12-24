import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deleteBlob,
  getBlobBuffer,
  isBlobStorageConfigured,
  isBlobUrl,
  putBlob
} from './blobStorage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const TEMPLATES_DIR =
  process.env.VERCEL === '1'
    ? path.join(os.tmpdir(), 'spendflow-templates')
    : path.resolve(__dirname, '../../uploads/templates');

export const GENERATED_DOCS_DIR =
  process.env.VERCEL === '1'
    ? path.join(os.tmpdir(), 'spendflow-generated-docs')
    : path.resolve(__dirname, '../../uploads/generated-docs');

const TEMPLATE_FORMATS = {
  'application/pdf': { ext: ['.pdf'], format: 'pdf' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: ['.docx'],
    format: 'docx'
  },
  'text/html': { ext: ['.html', '.htm'], format: 'html' },
  'image/png': { ext: ['.png'], format: 'image' },
  'image/jpeg': { ext: ['.jpg', '.jpeg'], format: 'image' }
};

const EXT_TO_FORMAT = {
  '.pdf': { mime: 'application/pdf', format: 'pdf' },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    format: 'docx'
  },
  '.html': { mime: 'text/html', format: 'html' },
  '.htm': { mime: 'text/html', format: 'html' },
  '.png': { mime: 'image/png', format: 'image' },
  '.jpg': { mime: 'image/jpeg', format: 'image' },
  '.jpeg': { mime: 'image/jpeg', format: 'image' }
};

const SAFE_STORAGE_KEY_PATTERN = /^[a-z0-9][a-z0-9._/-]{0,180}$/i;

export function detectTemplateFormat(mimeType, originalName = '') {
  const baseMime = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
  const ext = path.extname(String(originalName || '')).toLowerCase();

  if (TEMPLATE_FORMATS[baseMime] && TEMPLATE_FORMATS[baseMime].ext.includes(ext)) {
    return {
      format: TEMPLATE_FORMATS[baseMime].format,
      mimeType: baseMime,
      extension: ext
    };
  }
  if (
    (!baseMime || baseMime === 'application/octet-stream') &&
    EXT_TO_FORMAT[ext]
  ) {
    return {
      format: EXT_TO_FORMAT[ext].format,
      mimeType: EXT_TO_FORMAT[ext].mime,
      extension: ext
    };
  }
  return null;
}

export function hasValidTemplateSignature(buffer, format) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (format === 'pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (format === 'docx') {
    // DOCX is a ZIP archive starting with PK\x03\x04
    return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  if (format === 'image') {
    const isPng =
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    return isPng || isJpeg;
  }
  if (format === 'html') {
    const text = buffer.toString('utf8', 0, Math.min(buffer.length, 4096)).toLowerCase();
    return text.includes('<html') || text.includes('<!doctype') || text.includes('<body') || text.includes('<div') || text.includes('{{');
  }
  return false;
}

export function sanitizeDocumentFilename(originalName = 'document') {
  return (
    path
      .basename(String(originalName || 'document'))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120) || 'document'
  );
}

function resolveSafeLocalPath(baseDir, storageKey) {
  if (typeof storageKey !== 'string' || !SAFE_STORAGE_KEY_PATTERN.test(storageKey)) {
    throw new Error('Invalid document storage key');
  }
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, path.basename(storageKey));
  if (!resolved.startsWith(normalizedBase)) {
    throw new Error('Invalid document storage path');
  }
  return resolved;
}

export function buildStorageKey(prefix, extension) {
  const safeExt = String(extension || '.bin').toLowerCase().replace(/[^a-z0-9.]/g, '');
  return `${prefix}-${Date.now()}-${crypto.randomUUID()}${safeExt}`;
}

export async function saveStoredDocument({
  kind = 'generated',
  buffer,
  filename,
  mimeType,
  storageDir,
  blobClient
}) {
  const isTemplate = kind === 'template';
  const baseDir = storageDir || (isTemplate ? TEMPLATES_DIR : GENERATED_DOCS_DIR);
  const blobPrefix = isTemplate ? 'templates' : 'generated-docs';
  const safeFilename = path.basename(String(filename || 'document.bin')).replace(/[^a-zA-Z0-9._-]/g, '_');

  if (!storageDir && (blobClient || isBlobStorageConfigured())) {
    const result = await putBlob(`${blobPrefix}/${safeFilename}`, buffer, {
      contentType: mimeType || 'application/octet-stream',
      blobClient
    });
    return { storageKey: result.url, storageType: 'blob' };
  }

  fs.mkdirSync(baseDir, { recursive: true });
  const targetPath = resolveSafeLocalPath(baseDir, safeFilename);
  await fs.promises.writeFile(targetPath, buffer);
  return { storageKey: safeFilename, storageType: 'local' };
}

export async function readStoredDocument({
  kind = 'generated',
  storageKey,
  storageDir,
  blobClient
}) {
  if (!storageKey || typeof storageKey !== 'string') {
    const err = new Error('Stored document reference is missing');
    err.code = 'ENOENT';
    throw err;
  }

  if (isBlobUrl(storageKey)) {
    const { buffer, contentType } = await getBlobBuffer(storageKey, { blobClient });
    return { buffer, contentType };
  }

  const isTemplate = kind === 'template';
  const baseDir = storageDir || (isTemplate ? TEMPLATES_DIR : GENERATED_DOCS_DIR);
  const blobPrefix = isTemplate ? 'templates' : 'generated-docs';

  if (!storageDir && (blobClient || isBlobStorageConfigured())) {
    try {
      const { buffer, contentType } = await getBlobBuffer(`${blobPrefix}/${path.basename(storageKey)}`, {
        blobClient
      });
      return { buffer, contentType };
    } catch (error) {
      const localPath = resolveSafeLocalPath(baseDir, storageKey);
      if (fs.existsSync(localPath)) {
        return { buffer: await fs.promises.readFile(localPath), contentType: '' };
      }
      throw error;
    }
  }

  const targetPath = resolveSafeLocalPath(baseDir, storageKey);
  if (!fs.existsSync(targetPath)) {
    const err = new Error('Stored document file not found');
    err.code = 'ENOENT';
    throw err;
  }
  return { buffer: await fs.promises.readFile(targetPath), contentType: '' };
}

export async function deleteStoredDocument({
  kind = 'generated',
  storageKey,
  storageDir,
  blobClient
}) {
  if (!storageKey || typeof storageKey !== 'string') return;
  const isTemplate = kind === 'template';
  const baseDir = storageDir || (isTemplate ? TEMPLATES_DIR : GENERATED_DOCS_DIR);
  const blobPrefix = isTemplate ? 'templates' : 'generated-docs';

  if (isBlobUrl(storageKey)) {
    await deleteBlob(storageKey, { blobClient });
    return;
  }

  if (!storageDir && (blobClient || isBlobStorageConfigured())) {
    await deleteBlob(`${blobPrefix}/${path.basename(storageKey)}`, { blobClient });
  }

  try {
    const targetPath = resolveSafeLocalPath(baseDir, storageKey);
    await fs.promises.unlink(targetPath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}
