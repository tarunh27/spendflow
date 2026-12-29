import { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { fetchReportsOverview } from '../api/client.js';
import { formatCurrency } from '../utils/format.js';

export function ReportsSection({
  projects = [],
  employees = [],
  expenses = [],
  invoices = [],
  onExportExpensesExcel,
  onExportProjectsExcel,
  onToast
}) {
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    groupBy: 'Project',
    projectId: 'all',
    category: 'all',
    employeeId: 'all'
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const categories = Array.from(new Set(expenses.map((e) => e.category).filter(Boolean)));

  const load = useCallback(async (active = filters) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchReportsOverview(active);
      setReport(res);
    } catch (err) {
      setError(err.message || 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load(filters);
  }, [load, filters]);

  function exportCsv(kind) {
    let rows = [];
    if (kind === 'expenses') {
      rows = [['Record', 'Description', 'Project', 'Category', 'Submitted by', 'Date', 'Amount', 'Status']].concat(
        expenses.map((x) => [
          x._id,
          x.description || x.name,
          x.projectId?.name || '',
          x.category,
          x.employeeId?.name || '',
          x.expenseDate ? new Date(x.expenseDate).toISOString().slice(0, 10) : '',
          x.amount,
          x.status
        ])
      );
    } else if (kind === 'invoices') {
      rows = [['Invoice', 'Customer', 'Project', 'Total', 'Collected', 'Balance', 'Status']].concat(
        invoices.map((i) => [
          i.invoiceNumber,
          i.customerSnapshot?.name || i.customerId?.name || '',
          i.projectId?.name || '',
          i.grandTotal,
          i.amountReceived,
          i.outstandingAmount,
          i.status
        ])
      );
    } else {
      rows = [['Project', 'Budget', 'Approved spend', 'Remaining']].concat(
        (report?.projectComparison || []).map((p) => [p.name, p.budget, p.spent, p.remaining])
      );
    }

    const csv = rows
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.href = url;
    a.download = `spendflow-${kind}-report.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (onToast) onToast(`Exported ${kind} CSV`);
  }

  const kpis = report?.kpis || {
    approvedSpend: 0,
    supplierBillsDue: 0,
    customerCollections: 0,
    budgetRemaining: 0,
    matchedCount: 0
  };

  return (
    <>
      <div className="sf-page-head">
        <div>
          <h1>Reports</h1>
          <p>Make project spending, budget variance and collections easy to review.</p>
        </div>
        <div className="sf-head-buttons">
          <button type="button" className="btn" onClick={() => exportCsv('expenses')}>
            <Download size={14} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={14} /> Save as PDF
          </button>
        </div>
      </div>

      <div className="sf-filter-strip">
        <div className="sf-filter-control">
          <label>FROM</label>
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
          />
        </div>
        <div className="sf-filter-control">
          <label>TO</label>
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
          />
        </div>
        <div className="sf-filter-control">
          <label>GROUP BY</label>
          <select
            value={filters.groupBy}
            onChange={(e) => setFilters((f) => ({ ...f, groupBy: e.target.value }))}
          >
            <option value="Project">Project</option>
            <option value="Day">Day</option>
            <option value="Category / product">Category / product</option>
            <option value="Submitted by">Submitted by</option>
          </select>
        </div>
        <div className="sf-filter-control">
          <label>PROJECT</label>
          <select
            value={filters.projectId}
            onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}
          >
            <option value="all">All projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="sf-filter-control">
          <label>CATEGORY</label>
          <select
            value={filters.category}
            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="sf-filter-control">
          <label>SUBMITTED BY</label>
          <select
            value={filters.employeeId}
            onChange={(e) => setFilters((f) => ({ ...f, employeeId: e.target.value }))}
          >
            <option value="all">Everyone</option>
            {employees.map((emp) => (
              <option key={emp._id || emp.id} value={emp._id || emp.id}>{emp.name}</option>
            ))}
          </select>
        </div>
        <span className="sf-filter-help">
          {loading ? 'Loading...' : `${kpis.matchedCount} records • grouped by ${filters.groupBy}`}
        </span>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="sf-grid sf-metrics-4">
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Approved project expenses</div>
          <div className="sf-metric-value">{formatCurrency(kpis.approvedSpend)}</div>
        </div>
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Supplier bills due</div>
          <div className="sf-metric-value">{formatCurrency(kpis.supplierBillsDue)}</div>
        </div>
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Customer collections</div>
          <div className="sf-metric-value text-success">{formatCurrency(kpis.customerCollections)}</div>
        </div>
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Budget remaining</div>
          <div className="sf-metric-value">{formatCurrency(kpis.budgetRemaining)}</div>
        </div>
      </div>

      <div className="sf-card sf-chart-card" style={{ marginBottom: 15 }}>
        <div className="sf-card-head">
          <div>
            <div className="sf-card-title">Budget vs actual by project</div>
            <div className="sf-card-sub">Approved project spend against the budget entered by your team</div>
          </div>
        </div>
        <div className="sf-report-bars">
          {(report?.projectComparison || []).slice(0, 8).map((p) => (
            <div key={p._id} className="sf-report-column">
              <span className="value">
                {formatCurrency(p.spent)} / {formatCurrency(p.budget)}
              </span>
              <div
                className="stack"
                style={{ height: `${Math.max(8, p.percentUsed)}%`, opacity: p.spent === 0 ? 0.3 : 1 }}
              />
              <span className="month">{p.name}</span>
            </div>
          ))}
        </div>
        <div className="sf-chart-legend">
          <span><i className="sf-legend-dot dark" /> Approved spend</span>
          <span><i className="sf-legend-dot" /> Remaining budget</span>
        </div>
      </div>

      <div className="sf-grid sf-lower-grid">
        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Spend by category</h3>
          </div>
          {(report?.categoryBreakdown || []).length === 0 ? (
            <p className="muted-text">No approved expenses in this range.</p>
          ) : (
            report.categoryBreakdown.map((cat) => (
              <div key={cat.category} className="sf-doc-item">
                <div className="sf-doc-main">
                  <strong>{cat.category}</strong>
                  <span>{cat.percent}% of approved spend</span>
                  <div className="sf-progress" style={{ marginTop: 7 }}>
                    <span style={{ width: `${cat.percent}%` }} />
                  </div>
                </div>
                <strong>{formatCurrency(cat.amount)}</strong>
              </div>
            ))
          )}
        </div>

        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Useful report exports</h3>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-icon">▣</div>
            <div className="sf-doc-main">
              <strong>Project budget vs actual</strong>
              <span>Project and category level</span>
            </div>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => (onExportProjectsExcel ? onExportProjectsExcel() : exportCsv('project-budget'))}
            >
              Export
            </button>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-icon">₹</div>
            <div className="sf-doc-main">
              <strong>Customer outstanding</strong>
              <span>Invoices, paid and balance due</span>
            </div>
            <button type="button" className="btn btn-small" onClick={() => exportCsv('invoices')}>
              Export CSV
            </button>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-icon">▤</div>
            <div className="sf-doc-main">
              <strong>Expense register</strong>
              <span>Approved and pending records</span>
            </div>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => (onExportExpensesExcel ? onExportExpensesExcel() : exportCsv('expenses'))}
            >
              Export Excel
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
