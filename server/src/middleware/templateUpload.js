import multer from 'multer';
import { detectTemplateFormat } from '../services/documentStorage.js';

const DEFAULT_MAX_TEMPLATE_BYTES = 15 * 1024 * 1024;

export function createTemplateUploadMiddleware(options = {}) {
  const maxFileSizeBytes = options.maxFileSizeBytes || DEFAULT_MAX_TEMPLATE_BYTES;

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileSizeBytes,
      files: 1
    },
    fileFilter(_req, file, callback) {
      const detected = detectTemplateFormat(file.mimetype, file.originalname);
      if (!detected) {
        const error = new Error(
          'Unsupported template format. Upload a PDF, DOCX, HTML, PNG, or JPG/JPEG company template.'
        );
        error.statusCode = 400;
        return callback(error);
      }
      return callback(null, true);
    }
  });

  const single = upload.single('template');
  return function handleTemplateUpload(req, res, next) {
    single(req, res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          ok: false,
          error: `Template file is too large. Maximum allowed size is ${Math.round(maxFileSizeBytes / (1024 * 1024))} MB.`
        });
      }
      return res.status(error.statusCode || 400).json({
        ok: false,
        error: error.message || 'Invalid template upload'
      });
    });
  };
}
