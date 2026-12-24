import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Eye, FileText, Info } from 'lucide-react';
import {
  fetchInvoiceDocument,
  fetchProjectFinancialOverview,
  fetchQuotationDocument
} from '../api/client.js';
import { formatCurrency, formatDate } from '../utils/format.js';
import { DocumentPreviewModal } from './DocumentPreviewModal.jsx';

export function ProjectFinancialOverviewSection({ projects = [], isAdmin = false }) {
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (projects.length > 0 && !projects.some((p) => String(p._id) === String(selectedProjectId))) {
      setSelectedProjectId(String(projects[0]._id));
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const load = useCallback(async (pid) => {
    if (!pid) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchProjectFinancialOverview(pid, { isAdmin });
      setOverview(res.overview || null);
    } catch (err) {
      setError(err.message || 'Failed to load project financial overview');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (selectedProjectId) load(selectedProjectId);
  }, [selectedProjectId, load]);

  async function previewDoc(type, id, title) {
    setError('');
    try {
      const doc =
        type === 'quotation'
          ? await fetchQuotationDocument(id, { inline: true })
          : await fetchInvoiceDocument(id, { inline: true });
      const url = URL.createObjectURL(doc.blob);
      setPreview({ title, url, filename: doc.filename, mimeType: doc.mimeType });
    } catch (err) {
      setError(err.message || 'Document preview unavailable');
    }
  }

  const m = overview?.metrics;

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <BarChart3 size={18} />
          Project Financial Overview
        </h2>
        <div className="field inline-field">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            aria-label="Select project"
          >
            {projects.length === 0 && <option value="">No projects available</option>}
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {loading && <p className="muted-text">Loading project financials...</p>}

      {!loading && overview && m && (
        <>
          <div className="alert alert-warning">
            <Info size={15} />
            <span>{overview.accountingNote}</span>
          </div>

          <h3 className="section-subheading">Revenue Pipeline &amp; Collections (Separate)</h3>
          <div className="status-grid">
            <div className="status-tile">
              <div className="status-label">Quotation Value (Confirmed)</div>
              <div className="status-value">{formatCurrency(m.quotationValueConfirmed)}</div>
              <div className="muted-text small-text">
                Accepted: {formatCurrency(m.quotationValueAccepted)} • {m.quotationsCount} quote(s)
              </div>
            </div>
            <div className="status-tile">
              <div className="status-label">Invoiced Value (Issued)</div>
              <div className="status-value">{formatCurrency(m.invoicedValue)}</div>
              <div className="muted-text small-text">
                Outstanding: {formatCurrency(m.outstandingInvoiceBalance)} • {m.invoicesCount} invoice(s)
              </div>
            </div>
            <div className="status-tile">
              <div className="status-label">Payments Received</div>
              <div className="status-value text-success">{formatCurrency(m.paymentsReceived)}</div>
              <div className="muted-text small-text">{m.paymentsCount} payment record(s)</div>
            </div>
            <div className="status-tile">
              <div className="status-label">Project Budget</div>
              <div className="status-value">{formatCurrency(overview.project.budget)}</div>
              <div className={`small-text ${m.remainingBudget < 0 ? 'text-danger' : 'muted-text'}`}>
                Remaining: {formatCurrency(m.remainingBudget)}
              </div>
            </div>
          </div>

          <h3 className="section-subheading">Project Expenses (Separate from Revenue)</h3>
          <div className="status-grid">
            <div className="status-tile">
              <div className="status-label">Total Recorded Expenses</div>
              <div className="status-value">{formatCurrency(m.totalRecordedExpenses)}</div>
              <div className="muted-text small-text">{m.expensesCount} record(s)</div>
            </div>
            <div className="status-tile">
              <div className="status-label">Approved Expenses</div>
              <div className="status-value text-danger">{formatCurrency(m.approvedExpenses)}</div>
            </div>
            <div className="status-tile">
              <div className="status-label">Pending Expenses</div>
              <div className="status-value text-warning">{formatCurrency(m.pendingExpenses)}</div>
            </div>
            <div className="status-tile">
              <div className="status-label">Available After Pending</div>
              <div className="status-value">{formatCurrency(m.availableBudgetAfterPending)}</div>
            </div>
          </div>

          <h3 className="section-subheading">Category-wise Expense Breakdown</h3>
          {overview.categoryBreakdown.length === 0 ? (
            <p className="muted-text">No non-rejected expenses recorded for this project yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Count</th>
                    <th>Approved</th>
                    <th>Pending</th>
                    <th>Total</th>
                    <th>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.categoryBreakdown.map((cat) => {
                    const pct =
                      m.totalRecordedExpenses > 0
                        ? Math.round((cat.total / m.totalRecordedExpenses) * 100)
                        : 0;
                    return (
                      <tr key={cat.category}>
                        <td><strong>{cat.category}</strong></td>
                        <td>{cat.count}</td>
                        <td>{formatCurrency(cat.approved)}</td>
                        <td>{formatCurrency(cat.pending)}</td>
                        <td><strong>{formatCurrency(cat.total)}</strong></td>
                        <td>
                          <div className="bar-wrap">
                            <div className="bar-fill" style={{ width: `${pct}%` }} />
                            <span>{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="overview-docs-grid">
            <div>
              <h3 className="section-subheading">
                <FileText size={15} /> Linked Quotations ({overview.quotations.length})
              </h3>
              {overview.quotations.length === 0 ? (
                <p className="muted-text small-text">No quotations linked yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Number</th>
                        <th>Date</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th>Doc</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.quotations.map((q) => (
                        <tr key={q._id}>
                          <td><strong>{q.quotationNumber}</strong></td>
                          <td>{formatDate(q.quotationDate)}</td>
                          <td>{formatCurrency(q.grandTotal, q.currency)}</td>
                          <td><span className="pill pill-primary">{q.status}</span></td>
                          <td>
                            {q.hasDocument ? (
                              <button
                                type="button"
                                className="btn btn-small"
                                onClick={() => previewDoc('quotation', q._id, q.quotationNumber)}
                              >
                                <Eye size={13} /> View
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 className="section-subheading">
                <FileText size={15} /> Linked Invoices ({overview.invoices.length})
              </h3>
              {overview.invoices.length === 0 ? (
                <p className="muted-text small-text">No invoices linked yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Number</th>
                        <th>Total</th>
                        <th>Received</th>
                        <th>Status</th>
                        <th>Doc</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.invoices.map((inv) => (
                        <tr key={inv._id}>
                          <td><strong>{inv.invoiceNumber}</strong></td>
                          <td>{formatCurrency(inv.grandTotal, inv.currency)}</td>
                          <td>{formatCurrency(inv.amountReceived, inv.currency)}</td>
                          <td><span className="pill pill-primary">{inv.status}</span></td>
                          <td>
                            {inv.hasDocument ? (
                              <button
                                type="button"
                                className="btn btn-small"
                                onClick={() => previewDoc('invoice', inv._id, inv.invoiceNumber)}
                              >
                                <Eye size={13} /> View
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <DocumentPreviewModal preview={preview} onClose={() => setPreview(null)} />
    </section>
  );
}
