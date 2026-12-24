import { useCallback, useEffect, useState } from 'react';
import { Check, Download, Eye, Mail, X } from 'lucide-react';
import {
  fetchInvoiceDocument,
  fetchInvoices,
  fetchQuotationDocument,
  fetchQuotations,
  sendInvoiceToCustomer,
  sendQuotationToCustomer,
  transitionInvoiceStatus,
  transitionQuotationStatus
} from '../api/client.js';
import { formatCurrency, formatDateTime } from '../utils/format.js';
import { DocumentPreviewModal } from './DocumentPreviewModal.jsx';

function documentLabel(document, type) {
  return type === 'quotation' ? document.quotationNumber : document.invoiceNumber;
}

function EmailConfirmation({ target, onClose, onSend, busy }) {
  const [form, setForm] = useState({
    recipient: target.document.customerSnapshot?.email || '',
    subject: `${target.type === 'quotation' ? 'Quotation' : 'Invoice'} ${documentLabel(target.document, target.type)}`,
    message: `Please find the approved ${target.type} attached.`
  });

  function handleSubmit(event) {
    event.preventDefault();
    const confirmed = window.confirm(
      `Send the approved PDF to ${form.recipient} with subject "${form.subject}"?`
    );
    if (confirmed) onSend(form);
  }

  return (
    <div className="session-detail-box module-form">
      <div className="card-header">
        <h3>Confirm Approved PDF Delivery</h3>
        <button type="button" className="btn btn-small" onClick={onClose}><X size={14} /> Close</button>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="module-form-grid">
          <div className="field">
            <label htmlFor="delivery-recipient">Customer email address</label>
            <input id="delivery-recipient" type="email" required value={form.recipient} onChange={(event) => setForm((value) => ({ ...value, recipient: event.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor="delivery-subject">Email subject</label>
            <input id="delivery-subject" required maxLength="200" value={form.subject} onChange={(event) => setForm((value) => ({ ...value, subject: event.target.value }))} />
          </div>
          <div className="field field-span-2">
            <label htmlFor="delivery-message">Email message</label>
            <textarea id="delivery-message" rows="4" maxLength="10000" value={form.message} onChange={(event) => setForm((value) => ({ ...value, message: event.target.value }))} />
          </div>
        </div>
        <p className="muted-text">Attachment: approved PDF for {documentLabel(target.document, target.type)} (version {target.document.approvedDocumentVersion}).</p>
        <div className="btn-row">
          <button type="submit" className="btn btn-primary" disabled={busy}><Mail size={14} /> {busy ? 'Sending...' : 'Confirm and Send'}</button>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

export function DocumentVerificationSection() {
  const [quotations, setQuotations] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(null);
  const [emailTarget, setEmailTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
  }, [preview]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [quotationData, invoiceData] = await Promise.all([
        fetchQuotations(),
        fetchInvoices()
      ]);
      setQuotations(quotationData.quotations || []);
      setInvoices(invoiceData.invoices || []);
    } catch (err) {
      setError(err.message || 'Failed to load document verification queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function showPreview(document, type) {
    setError('');
    try {
      const result = type === 'quotation'
        ? await fetchQuotationDocument(document._id, { inline: true })
        : await fetchInvoiceDocument(document._id, { inline: true });
      if (preview?.url) URL.revokeObjectURL(preview.url);
      setPreview({
        title: `${type === 'quotation' ? 'Quotation' : 'Invoice'} ${documentLabel(document, type)}`,
        url: URL.createObjectURL(result.blob),
        filename: result.filename,
        mimeType: result.mimeType,
        allowDownload: ['approved', 'sent', 'issued', 'accepted'].includes(document.status)
      });
    } catch (err) {
      setError(err.message || 'Could not open document preview');
    }
  }

  async function downloadApproved(record, type) {
    setBusy(true);
    setError('');
    try {
      const result = type === 'quotation'
        ? await fetchQuotationDocument(record._id)
        : await fetchInvoiceDocument(record._id);
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Could not download approved PDF');
    } finally {
      setBusy(false);
    }
  }

  async function review(document, type, status, reason = '') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const transition = type === 'quotation' ? transitionQuotationStatus : transitionInvoiceStatus;
      await transition(document._id, {
        status,
        ...(status === 'rejected' ? { rejectionReason: reason } : {})
      });
      setRejectTarget(null);
      setRejectionReason('');
      setNotice(`${documentLabel(document, type)} ${status === 'approved' ? 'approved' : 'rejected'}.`);
      await load();
    } catch (err) {
      setError(err.message || 'Document review failed');
    } finally {
      setBusy(false);
    }
  }

  async function deliver(form) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const send = emailTarget.type === 'quotation' ? sendQuotationToCustomer : sendInvoiceToCustomer;
      await send(emailTarget.document._id, form);
      setNotice(`${documentLabel(emailTarget.document, emailTarget.type)} sent to ${form.recipient}.`);
      setEmailTarget(null);
      await load();
    } catch (err) {
      setError(err.message || 'Email delivery failed');
    } finally {
      setBusy(false);
    }
  }

  function renderTable(documents, type) {
    return (
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Document #</th><th>Customer / GSTIN</th><th>Created By</th><th>Submitted</th><th>Total / GST</th><th>Status</th><th>Review &amp; Delivery</th></tr>
          </thead>
          <tbody>
            {documents.map((document) => {
              const isPending = document.status === 'pending_approval';
              const isApproved = ['approved', 'sent', 'issued', 'accepted', 'partially_paid', 'paid', 'overdue'].includes(document.status);
              return (
                <tr key={document._id}>
                  <td>
                    <strong>{documentLabel(document, type)}</strong>
                    <div className="muted-text small-text">{type}</div>
                  </td>
                  <td>
                    {document.customerSnapshot?.name || document.customerId?.name || '—'}
                    <div className="muted-text small-text">GSTIN: {document.customerSnapshot?.gstNumber || '—'}</div>
                  </td>
                  <td>{document.createdBy?.name || document.createdBy?.email || '—'}</td>
                  <td>{formatDateTime(document.submittedAt || document.updatedAt)}</td>
                  <td>
                    <strong>{formatCurrency(document.grandTotal, document.currency)}</strong>
                    <div className="muted-text small-text">GST: {formatCurrency(document.taxAmount, document.currency)}</div>
                  </td>
                  <td>
                    <span className="pill pill-primary">{String(document.status).replace(/_/g, ' ')}</span>
                    {document.rejectionReason && <div className="rejection-note">{document.rejectionReason}</div>}
                  </td>
                  <td>
                    <div className="btn-row">
                      <button type="button" className="btn btn-small" onClick={() => showPreview(document, type)}><Eye size={13} /> PDF / Details</button>
                      {isPending && (
                        <>
                          <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={() => review(document, type, 'approved')}><Check size={13} /> Approve</button>
                          <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => { setRejectTarget({ document, type }); setRejectionReason(''); }}>Reject</button>
                        </>
                      )}
                      {isApproved && (
                        <>
                          <button type="button" className="btn btn-small" disabled={busy} onClick={() => downloadApproved(document, type)}><Download size={13} /> Approved PDF</button>
                          <button type="button" className="btn btn-small" disabled={busy} onClick={() => setEmailTarget({ document, type })}><Mail size={13} /> Send</button>
                        </>
                      )}
                    </div>
                    {document.deliveryHistory?.length > 0 && (
                      <details className="placeholder-guide">
                        <summary>Delivery history ({document.deliveryHistory.length})</summary>
                        {document.deliveryHistory.map((delivery, index) => (
                          <p key={`${delivery.deliveredAt}-${index}`} className="small-text">
                            {delivery.status}: {delivery.recipient}; {delivery.subject}; {formatDateTime(delivery.deliveredAt)}
                          </p>
                        ))}
                      </details>
                    )}
                  </td>
                </tr>
              );
            })}
            {documents.length === 0 && <tr><td colSpan="7">No documents found.</td></tr>}
          </tbody>
        </table>
      </div>
    );
  }

  const pendingQuotations = quotations.filter((document) => document.status === 'pending_approval');
  const pendingInvoices = invoices.filter((document) => document.status === 'pending_approval');

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">Document Verification</h2>
        <span className="pill pill-warning">{pendingQuotations.length + pendingInvoices.length} pending</span>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}
      {loading ? <p className="muted-text">Loading documents...</p> : (
        <>
          <h3>Pending Quotations</h3>
          {renderTable(pendingQuotations, 'quotation')}
          <h3>Pending Invoices</h3>
          {renderTable(pendingInvoices, 'invoice')}
          <details className="placeholder-guide">
            <summary>Approval and delivery history</summary>
            <h4>Quotations</h4>
            {renderTable(quotations.filter((document) => document.status !== 'pending_approval'), 'quotation')}
            <h4>Invoices</h4>
            {renderTable(invoices.filter((document) => document.status !== 'pending_approval'), 'invoice')}
          </details>
        </>
      )}

      {rejectTarget && (
        <form className="session-detail-box module-form" onSubmit={(event) => { event.preventDefault(); review(rejectTarget.document, rejectTarget.type, 'rejected', rejectionReason); }}>
          <div className="field">
            <label htmlFor="document-rejection-reason">Mandatory rejection reason for {documentLabel(rejectTarget.document, rejectTarget.type)}</label>
            <textarea id="document-rejection-reason" required minLength="1" maxLength="400" value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} />
          </div>
          <div className="btn-row">
            <button type="submit" className="btn btn-danger" disabled={busy}>Confirm Rejection</button>
            <button type="button" className="btn" onClick={() => setRejectTarget(null)}>Cancel</button>
          </div>
        </form>
      )}
      {emailTarget && (
        <EmailConfirmation
          key={`${emailTarget.type}-${emailTarget.document._id}`}
          target={emailTarget}
          busy={busy}
          onClose={() => setEmailTarget(null)}
          onSend={deliver}
        />
      )}
      <DocumentPreviewModal preview={preview} onClose={() => setPreview(null)} />
    </section>
  );
}
