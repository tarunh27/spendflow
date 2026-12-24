import { Download, FileText, X } from 'lucide-react';

export function DocumentPreviewModal({ preview, onClose }) {
  if (!preview) return null;

  const isPdf =
    preview.mimeType === 'application/pdf' || /\.pdf$/i.test(preview.filename || '');
  const isHtml =
    preview.mimeType === 'text/html' || /\.html?$/i.test(preview.filename || '');
  const isImage =
    preview.mimeType?.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif)$/i.test(preview.filename || '');

  function handleDownload() {
    const link = document.createElement('a');
    link.href = preview.url;
    link.download = preview.filename || 'document';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return (
    <div
      className="proof-preview-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="proof-preview-modal" role="dialog" aria-modal="true" aria-label={preview.title || 'Document preview'}>
        <header className="proof-preview-header">
          <div>
            <h3>{preview.title || 'Document Preview'}</h3>
            <span className="muted-text">{preview.filename}</span>
          </div>
          <div className="btn-row">
            {preview.allowDownload !== false && (
              <button type="button" className="btn btn-primary btn-small" onClick={handleDownload}>
                <Download size={14} /> Download
              </button>
            )}
            {isPdf && (
              <a
                className="btn btn-small"
                href={preview.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Tab
              </a>
            )}
            <button type="button" className="btn btn-small" onClick={onClose}>
              <X size={15} /> Close
            </button>
          </div>
        </header>

        {isImage ? (
          <img className="proof-preview-large" src={preview.url} alt={preview.title || 'Document preview'} />
        ) : isPdf ? (
          <iframe className="proof-preview-pdf" title="PDF Preview" src={preview.url} />
        ) : isHtml ? (
          <iframe
            className="proof-preview-pdf"
            title="HTML Document Preview"
            sandbox="allow-same-origin"
            src={preview.url}
          />
        ) : (
          <div className="doc-preview-fallback">
            <FileText size={38} />
            <p>
              This document is formatted as <strong>{preview.filename}</strong> (e.g., DOCX).
              Use the <strong>Download</strong> button above to open it with full original Word branding and layout.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
