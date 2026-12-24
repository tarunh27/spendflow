import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CreditCard,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Plus,
  Receipt,
  Trash2,
  X
} from 'lucide-react';
import {
  amendInvoice,
  createInvoice,
  extractInvoiceVoice,
  fetchCustomers,
  fetchInvoiceDetail,
  fetchInvoiceDocument,
  fetchInvoices,
  fetchInvoiceSummary,
  generateInvoiceDocument,
  recordInvoicePayment,
  transitionInvoiceStatus,
  updateInvoice
} from '../api/client.js';
import { formatCurrency, formatDate, formatDateTime } from '../utils/format.js';
import { SortableTableHeader, TablePagination } from './TableControls.jsx';
import { sortRows } from '../utils/table.js';
import { VoiceRecorderInput } from './VoiceRecorderInput.jsx';
import { DocumentPreviewModal } from './DocumentPreviewModal.jsx';

const EMPTY_ITEM = () => ({
  description: '',
  quantity: 1,
  unitPrice: 0,
  discountType: 'none',
  discountValue: 0
});

const STATUS_BADGE = {
  draft: 'pill-primary',
  pending_approval: 'pill-warning',
  approved: 'pill-success',
  rejected: 'pill-danger',
  issued: 'pill-primary',
  partially_paid: 'pill-warning',
  paid: 'pill-success',
  overdue: 'pill-danger',
  cancelled: 'pill-danger'
};

export function InvoiceManagerSection({ projects = [], isAdmin = false, onChanged, refreshSignal = 0 }) {
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [filters, setFilters] = useState({ status: 'all', customerId: 'all', startDate: '', endDate: '' });
  const [sort, setSort] = useState({ key: 'invoiceDate', direction: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [showBuilder, setShowBuilder] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState({
    customerId: '',
    projectId: '',
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    currency: 'INR',
    discountType: 'none',
    discountValue: 0,
    taxEnabled: false,
    taxLabel: 'GST',
    taxRate: 0,
    paymentTerms: '',
    termsAndConditions: '',
    notes: '',
    submissionSource: 'manual',
    voiceTranscript: '',
    missingFields: [],
    items: [EMPTY_ITEM()]
  });

  const [paymentTarget, setPaymentTarget] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Bank Transfer',
    referenceNumber: '',
    notes: ''
  });
  const [detailTarget, setDetailTarget] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [extractBusy, setExtractBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invRes, sumRes, custRes] = await Promise.all([
        fetchInvoices(filters),
        fetchInvoiceSummary(filters),
        fetchCustomers()
      ]);
      setInvoices(invRes.invoices || []);
      setSummary(sumRes.summary || null);
      setCustomers(custRes.customers || []);
    } catch (err) {
      setError(err.message || 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load, refreshSignal]);

  const sortedInvoices = useMemo(
    () =>
      sortRows(invoices, sort, (inv, key) => {
        if (key === 'customer') return inv.customerSnapshot?.name || inv.customerId?.name || '';
        if (key === 'invoiceDate') return inv.invoiceDate ? new Date(inv.invoiceDate).getTime() : 0;
        return inv[key];
      }),
    [invoices, sort]
  );
  const visible = sortedInvoices.slice((page - 1) * pageSize, page * pageSize);

  async function handleVoiceExtract(file) {
    setExtractBusy(true);
    setError('');
    try {
      const res = await extractInvoiceVoice(file);
      const ex = res.extracted || {};
      const matched = customers.find(
        (c) => ex.customer?.name && c.name.toLowerCase().includes(ex.customer.name.toLowerCase())
      );
      setForm((f) => ({
        ...f,
        customerId: matched?._id || f.customerId,
        invoiceDate: ex.documentDate || f.invoiceDate,
        dueDate: ex.dueDate || f.dueDate,
        currency: ex.currency || f.currency,
        discountType: ex.discountType || 'none',
        discountValue: ex.discountValue || 0,
        taxEnabled: Boolean(ex.taxEnabled),
        taxLabel: ex.taxLabel || f.taxLabel,
        taxRate: ex.taxRate || 0,
        paymentTerms: ex.paymentTerms || f.paymentTerms,
        notes: ex.notes || f.notes,
        submissionSource: 'voice',
        voiceTranscript: ex.transcript || '',
        missingFields: ex.missingFields || [],
        items:
          (ex.items || []).length > 0
            ? ex.items.map((item) => ({
                description: item.description || '',
                quantity: item.quantity || 1,
                unitPrice: item.unitPrice || 0,
                discountType: item.discountType || 'none',
                discountValue: item.discountValue || 0
              }))
            : f.items
      }));
      setNotice('Voice invoice extracted. Review all details and taxes before creating.');
    } finally {
      setExtractBusy(false);
    }
  }

  function startEdit(invoice) {
    setEditingId(invoice._id);
    setForm({
      customerId: invoice.customerId?._id || invoice.customerId || '',
      projectId: invoice.projectId?._id || invoice.projectId || '',
      invoiceDate: String(invoice.invoiceDate || '').slice(0, 10),
      dueDate: invoice.dueDate ? String(invoice.dueDate).slice(0, 10) : '',
      currency: invoice.currency || 'INR',
      discountType: invoice.discountType || 'none',
      discountValue: invoice.discountValue || 0,
      taxEnabled: Boolean(invoice.taxEnabled),
      taxLabel: invoice.taxLabel || 'GST',
      taxRate: invoice.taxRate || 0,
      paymentTerms: invoice.paymentTerms || '',
      termsAndConditions: invoice.termsAndConditions || '',
      notes: invoice.notes || '',
      submissionSource: invoice.submissionSource || 'manual',
      voiceTranscript: invoice.voiceTranscript || '',
      missingFields: invoice.missingFields || [],
      items: (invoice.items || []).map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountType: item.discountType || 'none',
        discountValue: item.discountValue || 0
      }))
    });
    setShowBuilder(true);
    setError('');
    setNotice('');
  }

  async function handleSave(e, submitForApproval = false) {
    e.preventDefault();
    if (!form.customerId) {
      setError('Please select a customer.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        ...form,
        projectId: form.projectId || null,
        dueDate: form.dueDate || null,
        discountValue: Number(form.discountValue) || 0,
        taxRate: form.taxEnabled ? Number(form.taxRate) || 0 : 0,
        items: form.items.map((i) => ({
          description: i.description,
          quantity: Number(i.quantity) || 0,
          unitPrice: Number(i.unitPrice) || 0,
          discountType: i.discountType || 'none',
          discountValue: Number(i.discountValue) || 0
        }))
      };
      let invoiceId = editingId;
      if (editingId) {
        await updateInvoice(editingId, payload);
      } else {
        const result = await createInvoice(payload);
        invoiceId = result.invoice?._id;
      }
      if (submitForApproval && invoiceId) {
        if (editingId && invoices.find((invoice) => invoice._id === editingId)?.status === 'rejected') {
          await transitionInvoiceStatus(invoiceId, { status: 'draft' });
        }
        await generateInvoiceDocument(invoiceId);
        await transitionInvoiceStatus(invoiceId, { status: 'pending_approval' });
        setNotice('Invoice PDF generated and submitted for Admin review.');
      } else {
        setNotice(editingId ? 'Invoice draft updated.' : 'Invoice created as draft with server-calculated totals.');
      }
      setShowBuilder(false);
      setEditingId('');
      setForm({
        customerId: '',
        projectId: '',
        invoiceDate: new Date().toISOString().slice(0, 10),
        dueDate: '',
        currency: 'INR',
        discountType: 'none',
        discountValue: 0,
        taxEnabled: false,
        taxLabel: 'GST',
        taxRate: 0,
        paymentTerms: '',
        termsAndConditions: '',
        notes: '',
        submissionSource: 'manual',
        voiceTranscript: '',
        missingFields: [],
        items: [EMPTY_ITEM()]
      });
      await load();
      if (onChanged) await onChanged();
    } catch (err) {
      setError(err.message || 'Failed to save invoice');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(inv, status) {
    let cancellationReason = '';
    if (status === 'cancelled') {
      cancellationReason = window.prompt('Enter cancellation reason for this invoice:') || '';
      if (!cancellationReason.trim()) return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (status === 'pending_approval') {
        if (inv.status === 'rejected') {
          await transitionInvoiceStatus(inv._id, { status: 'draft' });
        }
        await generateInvoiceDocument(inv._id);
      }
      await transitionInvoiceStatus(inv._id, { status, cancellationReason });
      setNotice(`Invoice ${inv.invoiceNumber} updated to ${status.replace('_', ' ')}.`);
      await load();
      if (onChanged) await onChanged();
    } catch (err) {
      setError(err.message || 'Failed to update invoice status');
    } finally {
      setBusy(false);
    }
  }

  async function handleAmend(inv) {
    const reason = window.prompt(`Reason for amending issued invoice ${inv.invoiceNumber}:`);
    if (!reason || !reason.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await amendInvoice(inv._id, { reason: reason.trim() });
      setNotice(`Amendment draft ${res.invoice.invoiceNumber} created (original preserved).`);
      await load();
    } catch (err) {
      setError(err.message || 'Amendment failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    if (!paymentTarget) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await recordInvoicePayment(paymentTarget._id, {
        amount: Number(paymentForm.amount),
        paymentDate: paymentForm.paymentDate,
        paymentMethod: paymentForm.paymentMethod,
        referenceNumber: paymentForm.referenceNumber,
        notes: paymentForm.notes,
        idempotencyKey: `pay-${paymentTarget._id}-${Date.now()}`
      });
      setNotice(
        `Payment recorded! Outstanding balance: ${formatCurrency(res.invoice.outstandingAmount, res.invoice.currency)} (${res.invoice.status}).`
      );
      setPaymentTarget(null);
      setPaymentForm({
        amount: '',
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'Bank Transfer',
        referenceNumber: '',
        notes: ''
      });
      await load();
      if (onChanged) await onChanged();
    } catch (err) {
      setError(err.message || 'Failed to record payment');
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateAndPreview(inv) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const genRes = await generateInvoiceDocument(inv._id);
      const updated = genRes.invoice;
      setNotice(
        updated.generatedDoc?.usedFallbackTemplate
          ? `Generated ${updated.invoiceNumber} using placeholder PDF (upload official invoice template in Admin → Templates).`
          : `Generated ${updated.invoiceNumber} from active company template.`
      );
      await load();
      const doc = await fetchInvoiceDocument(inv._id, { inline: true });
      const url = URL.createObjectURL(doc.blob);
      setPreview({
        title: `Invoice ${inv.invoiceNumber}`,
        url,
        filename: doc.filename,
        mimeType: doc.mimeType
      });
    } catch (err) {
      setError(err.message || 'Document generation failed');
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewExisting(inv) {
    try {
      const doc = await fetchInvoiceDocument(inv._id, { inline: true });
      const url = URL.createObjectURL(doc.blob);
      setPreview({
        title: `Invoice ${inv.invoiceNumber}`,
        url,
        filename: doc.filename,
        mimeType: doc.mimeType
      });
    } catch (err) {
      setError(err.message || 'Could not open invoice document');
    }
  }

  async function openDetail(inv) {
    try {
      const res = await fetchInvoiceDetail(inv._id);
      setDetailTarget(res);
    } catch (err) {
      setError(err.message || 'Could not load invoice details');
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Receipt size={18} />
          Invoice Management &amp; Payment Tracking ({invoices.length})
        </h2>
        <button type="button" className="btn btn-primary" onClick={() => { setShowBuilder((s) => !s); setEditingId(''); }}>
          <Plus size={15} /> {showBuilder ? 'Close Form' : 'Create Invoice'}
        </button>
      </div>

      {summary && (
        <div className="status-grid invoice-kpi-grid">
          <div className="status-tile">
            <div className="status-label">Total Invoices</div>
            <div className="status-value">{summary.totalInvoices}</div>
            <div className="muted-text small-text">
              Paid: {summary.paidCount} • Unpaid: {summary.unpaidCount} • Overdue: {summary.overdueCount}
            </div>
          </div>
          <div className="status-tile">
            <div className="status-label">Total Invoiced</div>
            <div className="status-value">{formatCurrency(summary.totalInvoicedAmount)}</div>
          </div>
          <div className="status-tile">
            <div className="status-label">Total Received</div>
            <div className="status-value text-success">{formatCurrency(summary.totalAmountReceived)}</div>
          </div>
          <div className="status-tile">
            <div className="status-label">Outstanding Balance</div>
            <div className="status-value text-danger">{formatCurrency(summary.outstandingBalance)}</div>
          </div>
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {showBuilder && (
        <form className="subpanel-form module-form" onSubmit={handleSave}>
          <h3>{editingId ? 'Edit Invoice Draft' : 'Independent Invoice (Voice or Manual)'}</h3>
          <VoiceRecorderInput
            label="Voice Invoice Input (Tamil / Tanglish / English)"
            onExtract={handleVoiceExtract}
            busy={extractBusy || busy}
          />
          {form.voiceTranscript && (
            <div className="transcript-box">
              <span className="status-label">Transcript</span>
              <p>{form.voiceTranscript}</p>
            </div>
          )}
          {form.missingFields?.length > 0 && (
            <div className="alert alert-warning">
              <AlertTriangle size={15} />
              <span>Missing details: {form.missingFields.join(' • ')}</span>
            </div>
          )}

          <div className="module-form-grid">
            <div className="field">
              <label>Customer *</label>
              <select
                required
                value={form.customerId}
                onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>{c.name} ({c.code})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Project (optional)</label>
              <select
                value={form.projectId}
                onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}
              >
                <option value="">None / Independent</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>{p.name} ({p.code})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Invoice Date *</label>
              <input
                type="date"
                required
                value={form.invoiceDate}
                onChange={(e) => setForm((f) => ({ ...f, invoiceDate: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Due Date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Currency</label>
              <input
                type="text"
                maxLength={3}
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
              />
            </div>
            <div className="field">
              <label>Payment Terms</label>
              <input
                type="text"
                value={form.paymentTerms}
                onChange={(e) => setForm((f) => ({ ...f, paymentTerms: e.target.value }))}
              />
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Description *</th>
                  <th>Qty *</th>
                  <th>Unit Price *</th>
                  <th>Discount</th>
                  <th>Disc. Val</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, idx) => (
                  <tr key={idx}>
                    <td>
                      <input
                        type="text"
                        required
                        value={item.description}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            items: f.items.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                          }))
                        }
                      />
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
                            items: f.items.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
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
                            items: f.items.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r))
                          }))
                        }
                      />
                    </td>
                    <td>
                      <select
                        value={item.discountType}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            items: f.items.map((r, i) => (i === idx ? { ...r, discountType: e.target.value } : r))
                          }))
                        }
                      >
                        <option value="none">None</option>
                        <option value="percent">%</option>
                        <option value="fixed">Fixed</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={item.discountType === 'none'}
                        value={item.discountValue}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            items: f.items.map((r, i) => (i === idx ? { ...r, discountValue: e.target.value } : r))
                          }))
                        }
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-icon-danger"
                        disabled={form.items.length === 1}
                        onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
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

          <div className="module-form-grid">
            <div className="field">
              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={form.taxEnabled}
                  onChange={(e) => setForm((f) => ({ ...f, taxEnabled: e.target.checked }))}
                />
                <span>Apply Tax (explicitly confirm — never assumed)</span>
              </label>
            </div>
            {form.taxEnabled && (
              <>
                <div className="field">
                  <label>Tax Label</label>
                  <input
                    type="text"
                    value={form.taxLabel}
                    onChange={(e) => setForm((f) => ({ ...f, taxLabel: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label>Tax Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={form.taxRate}
                    onChange={(e) => setForm((f) => ({ ...f, taxRate: e.target.value }))}
                  />
                </div>
              </>
            )}
          </div>
          <div className="btn-row">
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Saving...' : 'Save Draft'}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={(event) => handleSave(event, true)}>
              Submit for Admin Review
            </button>
            {editingId && <button type="button" className="btn" onClick={() => { setEditingId(''); setShowBuilder(false); }}>Cancel</button>}
          </div>
        </form>
      )}

      <div className="filter-bar">
        <div className="field">
          <label>Status</label>
          <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="issued">Issued</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div className="field">
          <label>Customer</label>
          <select value={filters.customerId} onChange={(e) => setFilters((f) => ({ ...f, customerId: e.target.value }))}>
            <option value="all">All Customers</option>
            {customers.map((c) => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>From Date</label>
          <input type="date" value={filters.startDate} onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))} />
        </div>
        <div className="field">
          <label>To Date</label>
          <input type="date" value={filters.endDate} onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))} />
        </div>
      </div>

      {!loading && sortedInvoices.length === 0 ? (
        <p className="muted-text">No invoices found.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <SortableTableHeader label="Invoice #" sortKey="invoiceNumber" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <SortableTableHeader label="Customer" sortKey="customer" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <SortableTableHeader label="Date" sortKey="invoiceDate" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <SortableTableHeader label="Total" sortKey="grandTotal" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <th>Received / Balance</th>
                <th>Status</th>
                <th>Document</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((inv) => (
                <tr key={inv._id}>
                  <td>
                    <strong>{inv.invoiceNumber}</strong>
                    {inv.quotationId?.quotationNumber && (
                      <div className="muted-text small-text">From {inv.quotationId.quotationNumber}</div>
                    )}
                  </td>
                  <td>{inv.customerSnapshot?.name || inv.customerId?.name || '—'}</td>
                  <td>
                    {formatDate(inv.invoiceDate)}
                    {inv.dueDate && <div className="muted-text small-text">Due: {formatDate(inv.dueDate)}</div>}
                  </td>
                  <td><strong>{formatCurrency(inv.grandTotal, inv.currency)}</strong></td>
                  <td>
                    <div className="text-success small-text">Recv: {formatCurrency(inv.amountReceived, inv.currency)}</div>
                    <div className="text-danger small-text">Bal: {formatCurrency(inv.outstandingAmount, inv.currency)}</div>
                  </td>
                  <td>
                    <span className={`pill ${STATUS_BADGE[inv.status] || 'pill-primary'}`}>
                      {inv.status.replace('_', ' ')}
                    </span>
                    {inv.rejectionReason && <div className="rejection-note">{inv.rejectionReason}</div>}
                  </td>
                  <td>
                    <div className="btn-row">
                      {['draft', 'rejected'].includes(inv.status) && (
                        <button type="button" className="btn btn-small" disabled={busy} onClick={() => handleGenerateAndPreview(inv)}>
                          <FileText size={13} /> {inv.generatedDoc?.storageKey ? 'Regen' : 'Generate'}
                        </button>
                      )}
                      {inv.generatedDoc?.storageKey &&
                        (isAdmin || !['approved', 'issued', 'partially_paid', 'paid', 'overdue'].includes(inv.status)) && (
                        <button type="button" className="btn btn-small" onClick={() => handlePreviewExisting(inv)}>
                          <Eye size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="btn-row">
                      {['draft', 'rejected'].includes(inv.status) && (
                        <>
                        <button type="button" className="btn btn-small" onClick={() => startEdit(inv)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn-small" disabled={busy} onClick={() => handleStatus(inv, 'pending_approval')}>
                          Submit
                        </button>
                        </>
                      )}
                      {isAdmin && ['draft', 'pending_approval'].includes(inv.status) && (
                        <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={() => handleStatus(inv, 'approved')}>
                          <Check size={13} /> Approve
                        </button>
                      )}
                      {isAdmin && inv.status === 'approved' && (
                        <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={() => handleStatus(inv, 'issued')}>
                          Issue
                        </button>
                      )}
                      {isAdmin && ['issued', 'partially_paid', 'overdue'].includes(inv.status) && (
                        <button
                          type="button"
                          className="btn btn-primary btn-small"
                          onClick={() => {
                            setPaymentTarget(inv);
                            setPaymentForm((pf) => ({ ...pf, amount: String(inv.outstandingAmount) }));
                          }}
                        >
                          <CreditCard size={13} /> Pay
                        </button>
                      )}
                      {isAdmin && ['approved', 'issued', 'overdue', 'partially_paid'].includes(inv.status) && (
                        <button type="button" className="btn btn-small" onClick={() => handleAmend(inv)}>
                          Amend
                        </button>
                      )}
                      {isAdmin && !['paid', 'cancelled'].includes(inv.status) && (
                        <button type="button" className="btn btn-danger btn-small" onClick={() => handleStatus(inv, 'cancelled')}>
                          Cancel
                        </button>
                      )}
                      <button type="button" className="btn btn-small" onClick={() => openDetail(inv)}>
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
      {sortedInvoices.length > 0 && (
        <TablePagination
          page={page}
          setPage={setPage}
          pageSize={pageSize}
          setPageSize={setPageSize}
          totalItems={sortedInvoices.length}
        />
      )}

      {paymentTarget && (
        <form className="rejection-modal-box module-form" onSubmit={handleRecordPayment}>
          <div className="card-header">
            <h3>
              Record Payment — {paymentTarget.invoiceNumber} (Outstanding:{' '}
              {formatCurrency(paymentTarget.outstandingAmount, paymentTarget.currency)})
            </h3>
            <button type="button" className="btn btn-small" onClick={() => setPaymentTarget(null)}>
              <X size={14} /> Close
            </button>
          </div>
          <div className="module-form-grid">
            <div className="field">
              <label>Amount Received *</label>
              <input
                type="number"
                min="0.01"
                max={paymentTarget.outstandingAmount}
                step="0.01"
                required
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Payment Date *</label>
              <input
                type="date"
                required
                value={paymentForm.paymentDate}
                onChange={(e) => setPaymentForm((p) => ({ ...p, paymentDate: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Payment Method</label>
              <select
                value={paymentForm.paymentMethod}
                onChange={(e) => setPaymentForm((p) => ({ ...p, paymentMethod: e.target.value }))}
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="UPI / GPay">UPI / GPay</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Cheque">Cheque</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="field">
              <label>Payment Reference (unique per invoice)</label>
              <input
                type="text"
                placeholder="UTR / Transaction ID"
                value={paymentForm.referenceNumber}
                onChange={(e) => setPaymentForm((p) => ({ ...p, referenceNumber: e.target.value }))}
              />
            </div>
            <div className="field field-span-2">
              <label>Notes</label>
              <input
                type="text"
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <FileSpreadsheet size={14} /> {busy ? 'Recording...' : 'Confirm Payment'}
          </button>
        </form>
      )}

      {detailTarget && (
        <div className="session-detail-box module-form">
          <div className="card-header">
            <h3>Payment &amp; Audit History — {detailTarget.invoice.invoiceNumber}</h3>
            <button type="button" className="btn btn-small" onClick={() => setDetailTarget(null)}>
              Close
            </button>
          </div>
          <h4>Payments ({(detailTarget.payments || []).length})</h4>
          {(detailTarget.payments || []).length === 0 ? (
            <p className="muted-text small-text">No payments recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {detailTarget.payments.map((p) => (
                    <tr key={p._id}>
                      <td>{formatDate(p.paymentDate)}</td>
                      <td><strong>{formatCurrency(p.amount, p.currency)}</strong></td>
                      <td>{p.paymentMethod}</td>
                      <td>{p.referenceNumber || '—'}</td>
                      <td>{p.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h4>Audit History</h4>
          <ul className="audit-list">
            {(detailTarget.invoice.auditHistory || []).map((entry, idx) => (
              <li key={idx}>
                <strong>{entry.action.toUpperCase()}</strong> ({formatDateTime(entry.timestamp)}) — {entry.note}
              </li>
            ))}
          </ul>
        </div>
      )}

      <DocumentPreviewModal preview={preview} onClose={() => setPreview(null)} />
    </section>
  );
}
