import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  Info,
  Power,
  Settings2,
  Upload,
  X
} from 'lucide-react';
import {
  fetchTemplateFile,
  fetchTemplatePlaceholders,
  fetchTemplates,
  setTemplateActiveStatus,
  updateTemplate,
  uploadTemplate
} from '../api/client.js';
import { formatDateTime } from '../utils/format.js';

export function TemplateManagerSection({ isAdmin = true }) {
  const [templates, setTemplates] = useState([]);
  const [placeholders, setPlaceholders] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [uploadForm, setUploadForm] = useState({
    templateType: 'quotation',
    name: '',
    code: 'OFFICIAL-QUOTE',
    description: '',
    isActive: isAdmin,
    file: null
  });
  const [mappingTarget, setMappingTarget] = useState(null);
  const [mappingRows, setMappingRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tplRes, phRes] = await Promise.all([
        fetchTemplates({ templateType: typeFilter }),
        fetchTemplatePlaceholders()
      ]);
      setTemplates(tplRes.templates || []);
      setPlaceholders(phRes.placeholders || []);
    } catch (err) {
      setError(err.message || 'Failed to load templates');
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!uploadForm.file) {
      setError('Please select a PDF, DOCX, HTML, PNG, or JPG company template file.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const formData = new FormData();
      formData.append('template', uploadForm.file);
      formData.append('templateType', uploadForm.templateType);
      formData.append('name', uploadForm.name);
      formData.append('code', uploadForm.code);
      formData.append('description', uploadForm.description);
      formData.append('isActive', String(uploadForm.isActive));

      const res = await uploadTemplate(formData);
      setNotice(
        `Uploaded ${res.template.templateType} template "${res.template.name}" v${res.template.version} (${res.template.format.toUpperCase()}).`
      );
      setUploadForm((f) => ({ ...f, name: '', description: '', file: null, isActive: isAdmin }));
      await load();
    } catch (err) {
      setError(err.message || 'Template upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(template) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await setTemplateActiveStatus(template._id, !template.isActive);
      setNotice(
        !template.isActive
          ? `"${template.name}" v${template.version} is now the active ${template.templateType} template.`
          : `"${template.name}" v${template.version} deactivated.`
      );
      await load();
    } catch (err) {
      setError(err.message || 'Failed to update template status');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadOriginal(template) {
    try {
      const { blob, filename } = await fetchTemplateFile(template._id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message || 'Could not download template');
    }
  }

  function openMappingEditor(template) {
    setMappingTarget(template);
    setMappingRows(
      (template.fieldMappings || []).length > 0
        ? template.fieldMappings.map((m) => ({ ...m }))
        : [
            { key: 'documentNumber', page: 0, x: 420, y: 760, fontSize: 11, maxWidth: 140, align: 'left', bold: true },
            { key: 'customerName', page: 0, x: 48, y: 690, fontSize: 10, maxWidth: 240, align: 'left', bold: true },
            { key: 'grandTotal', page: 0, x: 420, y: 180, fontSize: 12, maxWidth: 140, align: 'right', bold: true }
          ]
    );
  }

  async function saveMappings() {
    if (!mappingTarget) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateTemplate(mappingTarget._id, { fieldMappings: mappingRows });
      setNotice('Field overlay mappings saved.');
      setMappingTarget(null);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to save field mappings');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <FileCode2 size={18} />
          Company Document Templates (Quotations &amp; Invoices)
        </h2>
      </div>

      <div className="alert alert-warning">
        <Info size={15} />
        <span>
          Upload an existing company template (<strong>DOCX</strong> with <code>{'{{placeholder}}'}</code> tags,
          <strong> PDF</strong> with AcroForm fields or coordinate overlay mapping, <strong>HTML</strong>, or
          <strong> PNG/JPG</strong> letterhead). SpendFlow preserves your original logo, branding, headers, footers,
          and terms &amp; conditions and only populates dynamic fields. Re-uploading with the same Template Code creates
          a new version automatically.
        </span>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && (
        <div className="alert alert-success">
          <CheckCircle2 size={15} /> {notice}
        </div>
      )}

      <form className="subpanel-form module-form" onSubmit={handleUpload}>
        <h3>
          <Upload size={15} /> Upload / Version Official Template
        </h3>
        <div className="module-form-grid">
          <div className="field">
            <label>Template Type *</label>
            <select
              value={uploadForm.templateType}
              onChange={(e) => {
                const t = e.target.value;
                setUploadForm((f) => ({
                  ...f,
                  templateType: t,
                  code: t === 'invoice' ? 'OFFICIAL-INVOICE' : 'OFFICIAL-QUOTE'
                }));
              }}
            >
              <option value="quotation">Quotation Template</option>
              {isAdmin && <option value="invoice">Invoice Template</option>}
            </select>
          </div>
          <div className="field">
            <label>Template Name *</label>
            <input
              type="text"
              required
              placeholder="Official Company Quotation 2026"
              value={uploadForm.name}
              onChange={(e) => setUploadForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label>Template Code * (reuse to version)</label>
            <input
              type="text"
              required
              value={uploadForm.code}
              onChange={(e) => setUploadForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
          </div>
          <div className="field">
            <label>Template File * (PDF, DOCX, HTML, PNG, JPG)</label>
            <input
              type="file"
              required
              accept=".pdf,.docx,.html,.htm,.png,.jpg,.jpeg"
              onChange={(e) => setUploadForm((f) => ({ ...f, file: e.target.files?.[0] || null }))}
            />
          </div>
          <div className="field field-span-2">
            <label>Description / Notes</label>
            <input
              type="text"
              placeholder="e.g., Official letterhead with logo and standard T&C"
              value={uploadForm.description}
              onChange={(e) => setUploadForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
        </div>
        {isAdmin ? (
          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={uploadForm.isActive}
              onChange={(e) => setUploadForm((f) => ({ ...f, isActive: e.target.checked }))}
            />
            <span>Set as active {uploadForm.templateType} template immediately</span>
          </label>
        ) : (
          <p className="muted-text small-text">Uploaded templates remain inactive until Admin reviews and activates them.</p>
        )}
        <div className="btn-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Upload size={15} /> {busy ? 'Uploading...' : 'Upload Template'}
          </button>
        </div>
      </form>

      <details className="placeholder-guide">
        <summary>Available Placeholder Tokens ({placeholders.length}) — click to expand</summary>
        <div className="placeholder-chips">
          {placeholders.map((p) => (
            <code key={p} className="placeholder-chip">{`{{${p}}}`}</code>
          ))}
        </div>
        <p className="muted-text small-text">
          For repeatable line items in DOCX or HTML templates, wrap a table row/block in{' '}
          <code>{'{{#items}}'}</code> ... <code>{'{{/items}}'}</code> with{' '}
          <code>{'{{index}}'}</code>, <code>{'{{description}}'}</code>, <code>{'{{quantity}}'}</code>,{' '}
          <code>{'{{unitPrice}}'}</code>, <code>{'{{discount}}'}</code>, <code>{'{{taxRate}}'}</code>,{' '}
          <code>{'{{taxAmount}}'}</code>, and <code>{'{{lineTotal}}'}</code>.
        </p>
      </details>

      <div className="filter-bar">
        <div className="field">
          <label>Filter by Type</label>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All Templates</option>
            <option value="quotation">Quotation Templates</option>
            <option value="invoice">Invoice Templates</option>
          </select>
        </div>
      </div>

      {!loading && templates.length === 0 ? (
        <p className="muted-text">
        No templates uploaded yet. Admin approval of an official template is required before final PDFs can be generated.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Name / Code</th>
                <th>Version</th>
                <th>Format</th>
                <th>Detected Fields</th>
                <th>Uploaded</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t._id}>
                  <td>
                    <span className="pill pill-primary">{t.templateType}</span>
                  </td>
                  <td>
                    <strong>{t.name}</strong>
                    <div className="muted-text small-text">{t.code}</div>
                  </td>
                  <td>v{t.version}</td>
                  <td>{t.format.toUpperCase()}</td>
                  <td>
                    {t.hasAcroForm && <span className="pill pill-success">AcroForm</span>}{' '}
                    {(t.placeholders || []).length > 0
                      ? `${t.placeholders.length} field(s)`
                      : t.fieldMappings?.length
                        ? `${t.fieldMappings.length} mapping(s)`
                        : 'Configure mappings'}
                  </td>
                  <td>{formatDateTime(t.createdAt)}</td>
                  <td>
                    <span className={`pill ${t.isActive ? 'pill-success' : 'pill-warning'}`}>
                      {t.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div className="btn-row">
                      {isAdmin && (
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={busy}
                          onClick={() => handleToggleActive(t)}
                        >
                          <Power size={13} /> {t.isActive ? 'Deactivate' : 'Set Active'}
                        </button>
                      )}
                      {isAdmin && (t.format === 'pdf' || t.format === 'image') && (
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => openMappingEditor(t)}
                        >
                          <Settings2 size={13} /> Map Fields
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => handleDownloadOriginal(t)}
                        >
                          <Download size={13} /> Original
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mappingTarget && (
        <div className="session-detail-box module-form">
          <div className="card-header">
            <h3>
              Coordinate Overlay Mapping — {mappingTarget.name} (v{mappingTarget.version})
            </h3>
            <button type="button" className="btn btn-small" onClick={() => setMappingTarget(null)}>
              <X size={14} /> Close
            </button>
          </div>
          <p className="muted-text small-text">
            Map dynamic fields onto exact PDF/image coordinates (origin bottom-left, A4 width ≈ 595, height ≈ 842).
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Field Key</th>
                  <th>Page</th>
                  <th>X</th>
                  <th>Y</th>
                  <th>Font Size</th>
                  <th>Max Width</th>
                  <th>Align</th>
                  <th>Bold</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {mappingRows.map((row, idx) => (
                  <tr key={idx}>
                    <td>
                      <select
                        value={row.key}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r))
                          )
                        }
                      >
                        {placeholders.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={row.page}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, page: Number(e.target.value) } : r))
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        value={row.x}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, x: Number(e.target.value) } : r))
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        value={row.y}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, y: Number(e.target.value) } : r))
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="6"
                        max="48"
                        value={row.fontSize}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, fontSize: Number(e.target.value) } : r))
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={row.maxWidth}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, maxWidth: Number(e.target.value) } : r))
                          )
                        }
                      />
                    </td>
                    <td>
                      <select
                        value={row.align}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, align: e.target.value } : r))
                          )
                        }
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={Boolean(row.bold)}
                        onChange={(e) =>
                          setMappingRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, bold: e.target.checked } : r))
                          )
                        }
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-icon-danger"
                        onClick={() => setMappingRows((rows) => rows.filter((_, i) => i !== idx))}
                      >
                        <X size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-small"
              onClick={() =>
                setMappingRows((rows) => [
                  ...rows,
                  { key: 'itemsText', page: 0, x: 48, y: 540, fontSize: 9.5, maxWidth: 495, align: 'left', bold: false }
                ])
              }
            >
              + Add Mapping
            </button>
            <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={saveMappings}>
              {busy ? 'Saving...' : 'Save Mappings'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
