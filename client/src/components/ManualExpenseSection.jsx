import { useState } from 'react';
import { CheckCircle2, Plus, Upload } from 'lucide-react';
import { createManualExpense, verifyPaymentProof } from '../api/client.js';
import { formatCurrency } from '../utils/format.js';

const CATEGORIES = ['Travel', 'Materials', 'Labour', 'Food', 'Lodging', 'Utilities', 'Equipment', 'Software', 'Other'];

export function ManualExpenseSection({
  projects = [],
  customers = [],
  quotations = [],
  invoices = [],
  onCreated
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    projectId: '',
    recordType: 'Site expense',
    customerId: '',
    quotationId: '',
    invoiceId: '',
    name: '',
    category: 'Other',
    description: '',
    amount: '',
    currency: 'INR',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentType: 'UPI / GPay'
  });
  const [proofFile, setProofFile] = useState(null);
  const [proofStatus, setProofStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleProofChange(file) {
    setProofFile(file || null);
    setProofStatus(null);
    if (!file) return;
    const amt = Number(form.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter the expense amount before uploading a payment proof so it can be verified.');
      return;
    }
    setVerifying(true);
    setError('');
    try {
      const res = await verifyPaymentProof({
        file,
        expectedAmount: amt,
        expectedCurrency: form.currency
      });
      setProofStatus(res.verification || null);
    } catch (err) {
      setProofStatus({ error: err.message || 'Verification failed' });
    } finally {
      setVerifying(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) fd.append(k, String(v));
      });
      if (proofFile) {
        fd.append('proof', proofFile);
      }
      await createManualExpense(fd);
      setNotice('Expense submitted for review.');
      setForm((f) => ({
        ...f,
        name: '',
        description: '',
        amount: '',
        customerId: '',
        quotationId: '',
        invoiceId: ''
      }));
      setProofFile(null);
      setProofStatus(null);
      setOpen(false);
      if (onCreated) await onCreated();
    } catch (err) {
      setError(err.message || 'Failed to submit manual expense');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Plus size={18} />
          Manual Expense / Supplier Bill Entry
        </h2>
        <button type="button" className="btn btn-primary btn-small" onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide Form' : 'New Manual Entry'}
        </button>
      </div>

      {notice && (
        <div className="alert alert-success">
          <CheckCircle2 size={15} /> {notice}
        </div>
      )}
      {error && <div className="alert alert-danger">{error}</div>}

      {open && (
        <form className="subpanel-form module-form" onSubmit={handleSubmit}>
          <div className="module-form-grid">
            <div className="field">
              <label>Record Type</label>
              <select
                value={form.recordType}
                onChange={(e) => setForm((f) => ({ ...f, recordType: e.target.value }))}
              >
                <option value="Site expense">Site expense</option>
                <option value="Supplier bill">Supplier bill</option>
                <option value="Customer payment">Customer payment</option>
              </select>
            </div>
            <div className="field">
              <label>Project *</label>
              <select
                required
                value={form.projectId}
                onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Category *</label>
              <input
                type="text"
                required
                list="manual-exp-cats"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              />
              <datalist id="manual-exp-cats">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label>Description *</label>
              <input
                type="text"
                required
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Amount *</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Expense Date *</label>
              <input
                type="date"
                required
                value={form.expenseDate}
                onChange={(e) => setForm((f) => ({ ...f, expenseDate: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Payment Method</label>
              <select
                value={form.paymentType}
                onChange={(e) => setForm((f) => ({ ...f, paymentType: e.target.value }))}
              >
                <option value="UPI / GPay">UPI / GPay</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
                <option value="Other">Other</option>
              </select>
            </div>
            {customers.length > 0 && (
              <div className="field">
                <label>Customer (optional)</label>
                <select
                  value={form.customerId}
                  onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}
                >
                  <option value="">None</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {quotations.length > 0 && (
              <div className="field">
                <label>Related Quotation (optional)</label>
                <select
                  value={form.quotationId}
                  onChange={(e) => setForm((f) => ({ ...f, quotationId: e.target.value }))}
                >
                  <option value="">None</option>
                  {quotations.map((q) => (
                    <option key={q._id} value={q._id}>
                      {q.quotationNumber}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {invoices.length > 0 && (
              <div className="field">
                <label>Related Invoice (optional)</label>
                <select
                  value={form.invoiceId}
                  onChange={(e) => setForm((f) => ({ ...f, invoiceId: e.target.value }))}
                >
                  <option value="">None</option>
                  {invoices.map((inv) => (
                    <option key={inv._id} value={inv._id}>
                      {inv.invoiceNumber}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label>Payment Proof (PDF / Image, verified via Gemini)</label>
              <label className="btn btn-small">
                <Upload size={13} /> {proofFile ? proofFile.name : 'Choose Proof File'}
                <input
                  type="file"
                  className="sr-only"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => handleProofChange(e.target.files?.[0] || null)}
                />
              </label>
              {verifying && <span className="muted-text small-text">Verifying amount with Gemini...</span>}
              {proofStatus?.matches && (
                <span className="proof-verify-ok">
                  Verified: {formatCurrency(proofStatus.detectedAmount, proofStatus.currency)}
                </span>
              )}
              {proofStatus && !proofStatus.matches && (
                <span className="proof-verify-error">
                  {proofStatus.error ||
                    `Proof shows ${formatCurrency(proofStatus.detectedAmount, proofStatus.currency)} (does not match).`}
                </span>
              )}
            </div>
          </div>
          <div className="btn-row">
            <button type="submit" className="btn btn-primary" disabled={busy || verifying}>
              {busy ? 'Submitting...' : 'Submit Expense'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
