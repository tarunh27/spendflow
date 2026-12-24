import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightCircle,
  Check,
  Edit3,
  Eye,
  FileText,
  History,
  Plus,
  Send,
  Trash2,
  X
} from 'lucide-react';
import {
  convertQuotationToInvoice,
  createQuotation,
  extractQuotationVoice,
  fetchCustomers,
  fetchQuotationDetail,
  fetchQuotationDocument,
  fetchQuotations,
  generateQuotationDocument,
  transitionQuotationStatus,
  updateQuotation
} from '../api/client.js';
import { formatCurrency, formatDate, formatDateTime, toInputDate } from '../utils/format.js';
import { SortableTableHeader, TablePagination } from './TableControls.jsx';
import { sortRows } from '../utils/table.js';
import { VoiceRecorderInput } from './VoiceRecorderInput.jsx';
import { DocumentPreviewModal } from './DocumentPreviewModal.jsx';

const EMPTY_ITEM = () => ({
  description: '',
  quantity: 1,
  unitPrice: 0,
  discountType: 'none',
  discountValue: 0,
  uncertain: false,
  uncertaintyReason: ''
});

function computePreviewTotals(form) {
  const subtotal = (form.items || []).reduce((sum, item) => {
    const lineBase = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    const dVal = Number(item.discountValue) || 0;
    const disc =
      item.discountType === 'percent'
        ? (lineBase * dVal) / 100
        : item.discountType === 'fixed'
          ? Math.min(dVal, lineBase)
          : 0;
    return sum + Math.max(0, lineBase - disc);
  }, 0);
  const docDisc =
    form.discountType === 'percent'
      ? (subtotal * (Number(form.discountValue) || 0)) / 100
      : form.discountType === 'fixed'
        ? Math.min(Number(form.discountValue) || 0, subtotal)
        : 0;
  const taxable = Math.max(0, subtotal - docDisc);
  const taxAmount = form.taxEnabled ? (taxable * (Number(form.taxRate) || 0)) / 100 : 0;
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    discountAmount: Math.round(docDisc * 100) / 100,
    taxAmount: Math.round(taxAmount * 100) / 100,
    grandTotal: Math.round((taxable + taxAmount) * 100) / 100
  };
}

function emptyQuotationForm() {
  return {
    customerId: '',
    projectId: '',
    quotationNumber: '',
    quotationDate: new Date().toISOString().slice(0, 10),
    placeOfSupply: '',
    currency: 'INR',
    discountType: 'none',
    discountValue: 0,
    taxEnabled: true,
    taxLabel: 'GST',
    taxTreatment: 'IGST',
    taxRate: 18,
    submissionSource: 'manual',
    voiceTranscript: '',
    detectedLanguages: [],
    missingFields: [],
    uncertainFlags: [],
    customerSnapshot: {
      name: '',
      gstNumber: ''
    },
    items: [EMPTY_ITEM()]
  };
}

const STATUS_BADGE = {
  draft: 'pill-primary',
  pending_approval: 'pill-warning',
  approved: 'pill-success',
  sent: 'pill-primary',
  accepted: 'pill-success',
  rejected: 'pill-danger',
  expired: 'pill-warning'
};

export function QuotationManagerSection({ projects = [], isAdmin = false, onConvertedToInvoice, onChanged }) {
  const [quotations, setQuotations] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [filters, setFilters] = useState({ status: 'all', customerId: 'all', projectId: 'all' });
  const [sort, setSort] = useState({ key: 'quotationDate', direction: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [showBuilder, setShowBuilder] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(emptyQuotationForm);
  const [extractBusy, setExtractBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [qRes, cRes] = await Promise.all([fetchQuotations(filters), fetchCustomers()]);
      setQuotations(qRes.quotations || []);
      setCustomers(cRes.customers || []);
    } catch (err) {
      setError(err.message || 'Failed to load quotations');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const previewTotals = useMemo(() => computePreviewTotals(form), [form]);

  const sortedQuotations = useMemo(
    () =>
      sortRows(quotations, sort, (q, key) => {
        if (key === 'customer') return q.customerSnapshot?.name || q.customerId?.name || '';
        if (key === 'quotationDate') return q.quotationDate ? new Date(q.quotationDate).getTime() : 0;
        return q[key];
      }),
    [quotations, sort]
  );
  const visible = sortedQuotations.slice((page - 1) * pageSize, page * pageSize);

  function startNew() {
    setEditingId('');
    setForm(emptyQuotationForm());
    setShowBuilder(true);
    setError('');
    setNotice('');
  }

  function startEdit(q) {
    setEditingId(q._id);
    setForm({
      customerId: q.customerId?._id || q.customerId || '',
      projectId: q.projectId?._id || q.projectId || '',
      quotationNumber: q.quotationNumber || '',
      quotationDate: toInputDate(q.quotationDate),
      placeOfSupply: q.placeOfSupply || '',
      currency: q.currency || 'INR',
      discountType: q.discountType || 'none',
      discountValue: q.discountValue || 0,
      taxEnabled: q.taxEnabled !== undefined ? Boolean(q.taxEnabled) : true,
      taxLabel: q.taxLabel || 'GST',
      taxTreatment: q.taxTreatment || 'IGST',
      taxRate: q.taxRate !== undefined ? q.taxRate : 18,
      submissionSource: q.submissionSource || 'manual',
      voiceTranscript: q.voiceTranscript || '',
      detectedLanguages: q.detectedLanguages || [],
      missingFields: q.missingFields || [],
      uncertainFlags: [],
      customerSnapshot: q.customerSnapshot || { name: '', gstNumber: '' },
      items: (q.items || []).map((i) => ({
        description: i.description,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discountType: i.discountType || 'none',
        discountValue: i.discountValue || 0,
        uncertain: Boolean(i.uncertain),
        uncertaintyReason: i.uncertaintyReason || ''
      }))
    });
    setShowBuilder(true);
    setError('');
    setNotice('');
  }

  function handleCustomerPick(customerId) {
    const picked = customers.find((c) => String(c._id) === String(customerId));
    setForm((f) => ({
      ...f,
      customerId,
      customerSnapshot: picked
        ? {
            name: picked.name || '',
            contactPerson: picked.contactPerson || '',
            email: picked.email || '',
            phone: picked.phone || '',
            address: picked.address || '',
            gstNumber: picked.gstNumber || ''
          }
        : f.customerSnapshot
    }));
  }

  async function handleVoiceExtract(file) {
    setExtractBusy(true);
    setError('');
    try {
      const res = await extractQuotationVoice(file);
      const ex = res.extracted || {};
      const matchedCustomer = customers.find(
        (c) =>
          ex.customer?.name &&
          c.name.toLowerCase().includes(ex.customer.name.toLowerCase())
      );

      setForm((f) => ({
        ...f,
        customerId: matchedCustomer?._id || f.customerId,
        quotationNumber: ex.quotationNumber || f.quotationNumber,
        quotationDate: ex.documentDate || f.quotationDate,
        placeOfSupply: ex.placeOfSupply || f.placeOfSupply,
        currency: ex.currency || f.currency,
        taxEnabled: true,
        taxLabel: ex.taxLabel || 'GST',
        taxTreatment: ex.taxTreatment || f.taxTreatment || 'IGST',
        taxRate: ex.taxEnabled ? (ex.taxRate || 18) : (f.taxRate || 18),
        submissionSource: 'voice',
        voiceTranscript: ex.transcript || '',
        detectedLanguages: ex.detectedLanguages || [],
        missingFields: ex.missingFields || [],
        uncertainFlags: ex.uncertainFlags || [],
        customerSnapshot: {
          name: ex.customer?.name || matchedCustomer?.name || f.customerSnapshot.name || '',
          gstNumber: ex.customer?.gstNumber || matchedCustomer?.gstNumber || f.customerSnapshot.gstNumber || ''
        },
        items:
          (ex.items || []).length > 0
            ? ex.items.map((item) => ({
                description: item.description || '',
                quantity: item.quantity || 1,
                unitPrice: item.unitPrice || 0,
                discountType: 'none',
                discountValue: 0,
                uncertain: Boolean(item.uncertain),
                uncertaintyReason: item.uncertaintyReason || ''
              }))
            : f.items
      }));
      setNotice('Voice extracted with Gemini. Please review all fields and missing details before confirming.');
    } finally {
      setExtractBusy(false);
    }
  }

  async function handleSave(e, submitForApproval = false) {
    e.preventDefault();
    if (!form.customerId && !form.customerSnapshot?.name?.trim()) {
      setError('Please select a customer or enter a customer name before saving the quotation.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        ...form,
        projectId: form.projectId || null,
        validUntil: form.validUntil || null,
        discountValue: Number(form.discountValue) || 0,
        taxRate: form.taxEnabled ? Number(form.taxRate) || 0 : 0,
        items: form.items.map((i) => ({
          description: i.description,
          quantity: Number(i.quantity) || 0,
          unitPrice: Number(i.unitPrice) || 0,
          discountType: i.discountType || 'none',
          discountValue: Number(i.discountValue) || 0,
          uncertain: Boolean(i.uncertain),
          uncertaintyReason: i.uncertaintyReason || ''
        })),
        submitForApproval
      };

      let quotationId = editingId;
      if (editingId) {
        await updateQuotation(editingId, payload);
        setNotice('Quotation updated and server totals recalculated.');
      } else {
        const result = await createQuotation(payload);
        quotationId = result.quotation?._id;
        setNotice(
          submitForApproval
            ? 'Quotation created and submitted for approval.'
            : 'Quotation saved as draft.'
        );
      }
      if (submitForApproval && quotationId) {
        await generateQuotationDocument(quotationId);
        await transitionQuotationStatus(quotationId, { status: 'pending_approval' });
        setNotice('Quotation PDF generated and submitted for Admin review.');
      }

      setShowBuilder(false);
      setEditingId('');
      setForm(emptyQuotationForm());
      await load();
      if (onChanged) await onChanged();
    } catch (err) {
      setError(err.message || 'Failed to save quotation');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(q, status) {
    let rejectionReason = '';
    if (status === 'rejected') {
      rejectionReason = window.prompt('Enter rejection reason for this quotation:') || '';
      if (!rejectionReason.trim()) return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (status === 'pending_approval') {
        await generateQuotationDocument(q._id);
      }
      await transitionQuotationStatus(q._id, { status, rejectionReason });
      setNotice(`Quotation ${q.quotationNumber} marked as ${status.replace('_', ' ')}.`);
      await load();
      if (onChanged) await onChanged();
    } catch (err) {
      setError(err.message || 'Status update failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateAndPreview(q) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const genRes = await generateQuotationDocument(q._id);
      const updated = genRes.quotation;
      setNotice(
        updated.generatedDoc?.usedFallbackTemplate
          ? `Generated ${updated.quotationNumber} using placeholder PDF (no active company template uploaded yet).`
          : `Generated ${updated.quotationNumber} from active company template.`
      );
      await load();
      const doc = await fetchQuotationDocument(q._id, { inline: true });
      const url = URL.createObjectURL(doc.blob);
      setPreview({
        title: `Quotation ${q.quotationNumber}`,
        url,
        filename: doc.filename,
        mimeType: doc.mimeType
      });
    } catch (err) {
      setError(err.message || 'Failed to generate quotation document');
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewExisting(q) {
    setError('');
    try {
      const doc = await fetchQuotationDocument(q._id, { inline: true });
      const url = URL.createObjectURL(doc.blob);
      setPreview({
        title: `Quotation ${q.quotationNumber}`,
        url,
        filename: doc.filename,
        mimeType: doc.mimeType
      });
    } catch (err) {
      setError(err.message || 'Could not open quotation document');
    }
  }

  async function handleConvert(q) {
    if (!window.confirm(`Convert quotation ${q.quotationNumber} into a draft Invoice?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await convertQuotationToInvoice(q._id);
      setNotice(`Converted to Invoice ${res.invoice.invoiceNumber}.`);
      await load();
      if (onConvertedToInvoice) await onConvertedToInvoice(res.invoice);
    } catch (err) {
      setError(err.message || 'Conversion failed');
    } finally {
      setBusy(false);
    }
  }

  async function openHistory(q) {
    try {
      const res = await fetchQuotationDetail(q._id);
      setHistoryTarget(res.quotation);
    } catch (err) {
      setError(err.message || 'Could not load history');
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <FileText size={18} />
          Quotation Management ({quotations.length})
        </h2>
        <button type="button" className="btn btn-primary" onClick={startNew}>
          <Plus size={15} /> Create Quotation
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {showBuilder && (
        <form className="subpanel-form module-form" onSubmit={(e) => handleSave(e, false)}>
          <div className="card-header">
            <h3>{editingId ? 'Edit Quotation' : 'New Quotation (Voice or Manual)'}</h3>
            <button type="button" className="btn btn-small" onClick={() => setShowBuilder(false)}>
              <X size={14} /> Cancel
            </button>
          </div>

          <VoiceRecorderInput
            label="Voice Quotation Input (Tamil / Tanglish / English)"
            onExtract={handleVoiceExtract}
            busy={extractBusy || busy}
          />

          {form.voiceTranscript && (
            <div className="transcript-box">
              <span className="status-label">
                Transcript {form.detectedLanguages?.length ? `(${form.detectedLanguages.join(', ')})` : ''}
              </span>
              <p>{form.voiceTranscript}</p>
            </div>
          )}

          {(form.missingFields?.length > 0 || form.uncertainFlags?.length > 0) && (
            <div className="alert alert-warning">
              <AlertTriangle size={15} />
              <div>
                <strong>Review required before confirming:</strong>{' '}
                {[...(form.missingFields || []), ...(form.uncertainFlags || [])].join(' • ')}
              </div>
            </div>
          )}

          <div className="module-form-grid">
            <div className="field">
              <label>Company / Customer Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., ABC Technologies"
                value={form.customerSnapshot.name || ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    customerSnapshot: { ...f.customerSnapshot, name: e.target.value }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Customer GSTIN</label>
              <input
                type="text"
                placeholder="e.g., 33ABCDE1234F1Z5"
                value={form.customerSnapshot.gstNumber || ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    customerSnapshot: {
                      ...f.customerSnapshot,
                      gstNumber: e.target.value.toUpperCase()
                    }
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Date *</label>
              <input
                type="date"
                required
                value={form.quotationDate}
                onChange={(e) => setForm((f) => ({ ...f, quotationDate: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Quotation No</label>
              <input
                type="text"
                placeholder="Auto-generated if blank (e.g., QT-000007)"
                value={form.quotationNumber || ''}
                onChange={(e) => setForm((f) => ({ ...f, quotationNumber: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Place</label>
              <input
                type="text"
                placeholder="e.g., Puducherry (34) or Chennai"
                value={form.placeOfSupply || ''}
                onChange={(e) => setForm((f) => ({ ...f, placeOfSupply: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>GST Percentage (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.taxRate}
                onChange={(e) => {
                  const rate = Number(e.target.value) || 0;
                  setForm((f) => ({
                    ...f,
                    taxEnabled: rate > 0,
                    taxRate: e.target.value
                  }));
                }}
              />
            </div>
          </div>

          <h4>Service / Product Items</h4>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Description *</th>
                  <th>Quantity *</th>
                  <th>Amount / Rate *</th>
                  <th>Line Total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, idx) => {
                  const lineTotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
                  return (
                    <tr key={idx} className={item.uncertain ? 'row-uncertain' : ''}>
                      <td>
                        <input
                          type="text"
                          required
                          placeholder="Service or item description"
                          value={item.description}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              items: f.items.map((r, i) =>
                                i === idx ? { ...r, description: e.target.value } : r
                              )
                            }))
                          }
                        />
                        {item.uncertaintyReason && (
                          <div className="uncertainty-note">{item.uncertaintyReason}</div>
                        )}
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={item.quantity}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              items: f.items.map((r, i) =>
                                i === idx ? { ...r, quantity: e.target.value } : r
                              )
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={item.unitPrice}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              items: f.items.map((r, i) =>
                                i === idx ? { ...r, unitPrice: e.target.value } : r
                              )
                            }))
                          }
                        />
                      </td>
                      <td>
                        <strong>{formatCurrency(lineTotal, form.currency)}</strong>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-icon-danger"
                          disabled={form.items.length === 1}
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              items: f.items.filter((_, i) => i !== idx)
                            }))
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="btn btn-small"
            onClick={() => setForm((f) => ({ ...f, items: [...f.items, EMPTY_ITEM()] }))}
          >
            <Plus size={13} /> Add Item
          </button>

          <div className="calc-preview-bar">
            <span>Subtotal: <strong>{formatCurrency(previewTotals.subtotal, form.currency)}</strong></span>
            <span>
              GST ({form.taxRate || 0}%):{' '}
              <strong>{formatCurrency(previewTotals.taxAmount, form.currency)}</strong>
            </span>
            <span className="review-total-badge">
              Total Amount: <strong>{formatCurrency(previewTotals.grandTotal, form.currency)}</strong>
            </span>
          </div>

          <div className="btn-row">
            <button type="submit" className="btn" disabled={busy}>
              Save Draft
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={(e) => handleSave(e, true)}
            >
              <Send size={14} /> Confirm &amp; Submit for Approval
            </button>
          </div>
        </form>
      )}

      <div className="filter-bar">
        <div className="field">
          <label>Status</label>
          <select
            value={filters.status}
            onChange={(e) => {
              setFilters((f) => ({ ...f, status: e.target.value }));
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="sent">Sent</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="expired">Expired</option>
          </select>
        </div>
        <div className="field">
          <label>Customer</label>
          <select
            value={filters.customerId}
            onChange={(e) => {
              setFilters((f) => ({ ...f, customerId: e.target.value }));
              setPage(1);
            }}
          >
            <option value="all">All Customers</option>
            {customers.map((c) => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Project</label>
          <select
            value={filters.projectId}
            onChange={(e) => {
              setFilters((f) => ({ ...f, projectId: e.target.value }));
              setPage(1);
            }}
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {!loading && sortedQuotations.length === 0 ? (
        <p className="muted-text">No quotations found.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <SortableTableHeader label="Quotation #" sortKey="quotationNumber" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <SortableTableHeader label="Customer" sortKey="customer" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <SortableTableHeader label="Date" sortKey="quotationDate" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <SortableTableHeader label="Grand Total" sortKey="grandTotal" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <th>Status</th>
                <th>Document</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((q) => (
                <tr key={q._id}>
                  <td>
                    <strong>{q.quotationNumber}</strong>
                    {q.projectId?.name && <div className="muted-text small-text">{q.projectId.name}</div>}
                  </td>
                  <td>{q.customerSnapshot?.name || q.customerId?.name || '—'}</td>
                  <td>{formatDate(q.quotationDate)}</td>
                  <td><strong>{formatCurrency(q.grandTotal, q.currency)}</strong></td>
                  <td>
                    <span className={`pill ${STATUS_BADGE[q.status] || 'pill-primary'}`}>
                      {q.status.replace('_', ' ')}
                    </span>
                    {q.rejectionReason && <div className="rejection-note">{q.rejectionReason}</div>}
                  </td>
                  <td>
                    <div className="btn-row">
                      {['draft', 'rejected'].includes(q.status) && (
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={busy}
                          onClick={() => handleGenerateAndPreview(q)}
                        >
                          <FileText size={13} /> {q.generatedDoc?.storageKey ? 'Regenerate' : 'Generate'}
                        </button>
                      )}
                      {q.generatedDoc?.storageKey &&
                        (isAdmin || !['approved', 'sent', 'accepted'].includes(q.status)) && (
                        <button type="button" className="btn btn-small" onClick={() => handlePreviewExisting(q)}>
                          <Eye size={13} /> View
                        </button>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="btn-row">
                      {['draft', 'rejected'].includes(q.status) && (
                        <button type="button" className="btn btn-small" onClick={() => startEdit(q)}>
                          <Edit3 size={13} /> Edit
                        </button>
                      )}
                      {q.status === 'draft' && (
                        <button type="button" className="btn btn-small" disabled={busy} onClick={() => handleStatus(q, 'pending_approval')}>
                          Submit
                        </button>
                      )}
                      {isAdmin && q.status === 'pending_approval' && (
                        <>
                          <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={() => handleStatus(q, 'approved')}>
                            <Check size={13} /> Approve
                          </button>
                          <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => handleStatus(q, 'rejected')}>
                            Reject
                          </button>
                        </>
                      )}
                      {q.status === 'approved' && (
                        <button type="button" className="btn btn-small" disabled={busy} onClick={() => handleStatus(q, 'sent')}>
                          Mark Sent
                        </button>
                      )}
                      {isAdmin && ['approved', 'sent'].includes(q.status) && (
                        <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={() => handleStatus(q, 'accepted')}>
                          Mark Accepted
                        </button>
                      )}
                      {['approved', 'accepted'].includes(q.status) && (
                        <button type="button" className="btn btn-small" disabled={busy} onClick={() => handleConvert(q)}>
                          <ArrowRightCircle size={13} /> To Invoice
                        </button>
                      )}
                      <button type="button" className="btn btn-small" onClick={() => openHistory(q)}>
                        <History size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sortedQuotations.length > 0 && (
        <TablePagination
          page={page}
          setPage={setPage}
          pageSize={pageSize}
          setPageSize={setPageSize}
          totalItems={sortedQuotations.length}
        />
      )}

      {historyTarget && (
        <div className="session-detail-box">
          <div className="card-header">
            <h3>Audit History — {historyTarget.quotationNumber}</h3>
            <button type="button" className="btn btn-small" onClick={() => setHistoryTarget(null)}>
              Close
            </button>
          </div>
          <ul className="audit-list">
            {(historyTarget.auditHistory || []).map((entry, idx) => (
              <li key={idx}>
                <strong>{entry.action.toUpperCase()}</strong> ({formatDateTime(entry.timestamp)}) —{' '}
                {entry.note}
              </li>
            ))}
          </ul>
        </div>
      )}

      <DocumentPreviewModal preview={preview} onClose={() => setPreview(null)} />
    </section>
  );
}
