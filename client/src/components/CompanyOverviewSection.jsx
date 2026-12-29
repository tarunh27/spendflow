import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  FileText,
  FolderKanban,
  Mail,
  Plus,
  Receipt,
  Upload,
  Users,
  X
} from 'lucide-react';
import {
  createManualExpense,
  recordInvoicePayment,
  verifyPaymentProof
} from '../api/client.js';
import { formatCurrency } from '../utils/format.js';

export function CompanyOverviewSection({
  employees = [],
  projects = [],
  expenses = [],
  invoices = [],
  quotations = [],
  followups = [],
  onNavigate,
  onRefresh,
  onToast
}) {
  const [draftFilter, setDraftFilter] = useState({
    from: '',
    to: '',
    projectId: '',
    employeeId: ''
  });
  const [appliedFilter, setAppliedFilter] = useState({
    from: '',
    to: '',
    projectId: '',
    employeeId: ''
  });
  const [trendProjectId, setTrendProjectId] = useState('');

  // Add Record modal state (DB-backed)
  const [showAddModal, setShowAddModal] = useState(false);
  const [recordForm, setRecordForm] = useState({
    recordType: 'Site expense',
    amount: '',
    projectId: '',
    invoiceId: '',
    category: 'Materials',
    description: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentType: 'UPI / GPay',
    referenceNumber: ''
  });
  const [proofFile, setProofFile] = useState(null);
  const [proofStatus, setProofStatus] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const filteredExpenses = useMemo(() => {
    const fromTs = appliedFilter.from ? new Date(appliedFilter.from).getTime() : null;
    const toTs = appliedFilter.to ? new Date(appliedFilter.to).getTime() : null;
    return expenses.filter((exp) => {
      if (
        appliedFilter.projectId &&
        String(exp.projectId?._id || exp.projectId) !== appliedFilter.projectId
      ) {
        return false;
      }
      if (
        appliedFilter.employeeId &&
        String(exp.employeeId?._id || exp.employeeId) !== appliedFilter.employeeId
      ) {
        return false;
      }
      const d = new Date(exp.expenseDate || exp.createdAt || 0).getTime();
      if (fromTs && d < fromTs) return false;
      if (toTs && d > toTs) return false;
      return true;
    });
  }, [expenses, appliedFilter]);

  const isFiltered = Boolean(
    appliedFilter.from || appliedFilter.to || appliedFilter.projectId || appliedFilter.employeeId
  );

  // 6 KPI calculations
  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'active'),
    [projects]
  );
  const pendingExpenses = useMemo(
    () => filteredExpenses.filter((e) => e.status === 'pending'),
    [filteredExpenses]
  );
  const pendingAmount = useMemo(
    () => pendingExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [pendingExpenses]
  );
  const approvedSpend = useMemo(
    () =>
      filteredExpenses
        .filter((e) => e.status === 'approved')
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [filteredExpenses]
  );
  const totalBudget = useMemo(
    () => projects.reduce((sum, p) => sum + (Number(p.budget) || 0), 0),
    [projects]
  );
  const docsToReviewCount = useMemo(() => {
    const pendingQuotes = quotations.filter((q) => q.status === 'pending_approval').length;
    const pendingInvs = invoices.filter((i) => i.status === 'pending_approval').length;
    const flaggedReceipts = filteredExpenses.filter((e) => e.flaggedForReview && e.status === 'pending').length;
    return pendingQuotes + pendingInvs + flaggedReceipts;
  }, [quotations, invoices, filteredExpenses]);

  const invoiceStats = useMemo(() => {
    const nonCancelled = invoices.filter((i) => i.status !== 'cancelled');
    const now = Date.now();
    let totalInvoiced = 0;
    let received = 0;
    let outstanding = 0;
    let overdueAmount = 0;
    let partPaidCount = 0;

    for (const inv of nonCancelled) {
      const grand = Number(inv.grandTotal) || 0;
      const recv = Number(inv.amountReceived) || 0;
      const bal = Number(inv.outstandingAmount) || 0;
      totalInvoiced += grand;
      received += recv;
      outstanding += bal;
      if (inv.status === 'partially_paid') partPaidCount += 1;
      const isOverdue =
        inv.status === 'overdue' ||
        (['issued', 'partially_paid'].includes(inv.status) &&
          inv.dueDate &&
          new Date(inv.dueDate).getTime() < now);
      if (isOverdue) overdueAmount += bal;
    }

    const rate = totalInvoiced > 0 ? Math.round((received / totalInvoiced) * 1000) / 10 : 0;
    const remindersDue = followups.filter((f) => f.status !== 'Sent').length;
    return { totalInvoiced, received, outstanding, overdueAmount, partPaidCount, rate, remindersDue };
  }, [invoices, followups]);

  // 6-month Spend Trend
  const spendTrend = useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        label: d.toLocaleDateString('en-IN', { month: 'short' }),
        supplier: 0,
        site: 0
      });
    }
    const source = filteredExpenses.filter(
      (e) =>
        e.status === 'approved' &&
        (!trendProjectId || String(e.projectId?._id || e.projectId) === trendProjectId)
    );
    for (const exp of source) {
      const ed = new Date(exp.expenseDate || exp.createdAt);
      const bucket = months.find((m) => m.year === ed.getFullYear() && m.month === ed.getMonth());
      if (bucket) {
        if (exp.recordType === 'Supplier bill') bucket.supplier += Number(exp.amount) || 0;
        else bucket.site += Number(exp.amount) || 0;
      }
    }
    const maxVal = Math.max(
      1,
      ...months.map((m) => Math.max(m.supplier, m.site))
    );
    return months.map((m) => ({
      ...m,
      supplierPct: m.supplier > 0 ? Math.max(10, Math.round((m.supplier / maxVal) * 100)) : 4,
      sitePct: m.site > 0 ? Math.max(10, Math.round((m.site / maxVal) * 100)) : 4
    }));
  }, [filteredExpenses, trendProjectId]);

  const recentSubmissions = useMemo(
    () =>
      [...filteredExpenses]
        .sort(
          (a, b) =>
            new Date(b.expenseDate || b.createdAt || 0) -
            new Date(a.expenseDate || a.createdAt || 0)
        )
        .slice(0, 5),
    [filteredExpenses]
  );

  // Items needing attention (live from DB)
  const attentionItems = useMemo(() => {
    const list = [];
    for (const exp of filteredExpenses.filter((e) => e.flaggedForReview && e.status === 'pending').slice(0, 2)) {
      list.push({
        id: `flag-${exp._id}`,
        icon: Receipt,
        tone: 'teal',
        title: 'Receipt amount needs review',
        sub: `${exp.category} · ${exp.projectId?.name || 'Project'}`,
        rightText: formatCurrency(exp.amount, exp.currency),
        tab: 'expenses'
      });
    }
    for (const fu of followups.filter((f) => f.status !== 'Sent').slice(0, 2)) {
      list.push({
        id: `fu-${fu._id}`,
        icon: Clock,
        tone: 'amber',
        title: fu.status === 'Overdue' ? 'Overdue invoice reminder' : 'Invoice reminder due',
        sub: `${fu.referenceNumber || 'Invoice'} · ${fu.customerName}`,
        badge: fu.status,
        badgeTone: fu.status === 'Overdue' ? 'pill-danger' : 'pill-warning',
        tab: 'followups'
      });
    }
    for (const q of quotations.filter((q) => ['sent', 'pending_approval'].includes(q.status)).slice(0, 2)) {
      list.push({
        id: `qt-${q._id}`,
        icon: Mail,
        tone: 'blue',
        title: q.status === 'pending_approval' ? 'Quote awaiting approval' : 'Quote awaiting response',
        sub: `${q.quotationNumber} · ${q.customerSnapshot?.name || q.customerId?.name || 'Customer'}`,
        badge: q.status === 'pending_approval' ? 'Review' : 'Follow up',
        badgeTone: 'pill-primary',
        tab: 'quotes'
      });
    }
    for (const bill of filteredExpenses.filter((e) => e.recordType === 'Supplier bill' && e.status === 'pending').slice(0, 2)) {
      list.push({
        id: `bill-${bill._id}`,
        icon: FileText,
        tone: 'teal',
        title: 'Supplier bill approval',
        sub: `${bill.description || bill.category} · ${bill.projectId?.name || 'Project'}`,
        rightText: formatCurrency(bill.amount, bill.currency),
        tab: 'expenses'
      });
    }
    return list.slice(0, 5);
  }, [filteredExpenses, followups, quotations]);

  async function handleProofChange(file) {
    setProofFile(file || null);
    setProofStatus(null);
    if (!file) return;
    const amt = Number(recordForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setModalError('Enter the amount before uploading a payment proof.');
      return;
    }
    setVerifying(true);
    setModalError('');
    try {
      const res = await verifyPaymentProof({ file, expectedAmount: amt, expectedCurrency: 'INR' });
      setProofStatus(res.verification || null);
    } catch (err) {
      setProofStatus({ error: err.message || 'Verification failed' });
    } finally {
      setVerifying(false);
    }
  }

  async function handleAddRecordSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setModalError('');
    try {
      if (recordForm.recordType === 'Customer payment') {
        if (!recordForm.invoiceId) {
          setModalError('Select an issued/partially paid invoice to record payment.');
          setBusy(false);
          return;
        }
        await recordInvoicePayment(recordForm.invoiceId, {
          amount: Number(recordForm.amount),
          paymentDate: recordForm.expenseDate,
          paymentMethod: recordForm.paymentType,
          referenceNumber: recordForm.referenceNumber,
          notes: recordForm.description,
          idempotencyKey: `ov-pay-${recordForm.invoiceId}-${Date.now()}`
        });
        if (onToast) onToast('Customer payment recorded and invoice updated.');
      } else {
        if (!recordForm.projectId) {
          setModalError('Select a project.');
          setBusy(false);
          return;
        }
        const fd = new FormData();
        fd.append('projectId', recordForm.projectId);
        fd.append('recordType', recordForm.recordType);
        fd.append('category', recordForm.category);
        fd.append('description', recordForm.description);
        fd.append('amount', String(recordForm.amount));
        fd.append('currency', 'INR');
        fd.append('expenseDate', recordForm.expenseDate);
        fd.append('paymentType', recordForm.paymentType);
        if (proofFile) fd.append('proof', proofFile);
        await createManualExpense(fd);
        if (onToast) onToast(`${recordForm.recordType} submitted for review.`);
      }
      setShowAddModal(false);
      setProofFile(null);
      setProofStatus(null);
      setRecordForm((f) => ({ ...f, amount: '', description: '', referenceNumber: '' }));
      if (onRefresh) await onRefresh();
    } catch (err) {
      setModalError(err.message || 'Failed to save record');
    } finally {
      setBusy(false);
    }
  }

  const managersCount = new Set(
    projects.map((p) => p.managerName).filter(Boolean)
  ).size;

  return (
    <div className="sf-overview">
      <div className="sf-page-head">
        <div>
          <h1>Company overview</h1>
          <p>Monitor company expenses, project budgets, approvals and money due.</p>
        </div>
        <div className="sf-head-buttons">
          <button type="button" className="btn" onClick={() => onNavigate('quotes')}>
            <Plus size={14} /> New quote
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setRecordForm((f) => ({
                ...f,
                projectId: f.projectId || projects[0]?._id || ''
              }));
              setModalError('');
              setShowAddModal(true);
            }}
          >
            <Plus size={14} /> Add record
          </button>
        </div>
      </div>

      {/* Filter Strip */}
      <div className="sf-filter-strip">
        <div className="sf-filter-control">
          <label htmlFor="ov-from">FROM</label>
          <input
            id="ov-from"
            type="datetime-local"
            value={draftFilter.from}
            onChange={(e) => setDraftFilter((f) => ({ ...f, from: e.target.value }))}
          />
        </div>
        <div className="sf-filter-control">
          <label htmlFor="ov-to">TO</label>
          <input
            id="ov-to"
            type="datetime-local"
            value={draftFilter.to}
            onChange={(e) => setDraftFilter((f) => ({ ...f, to: e.target.value }))}
          />
        </div>
        <div className="sf-filter-control">
          <label htmlFor="ov-proj">PROJECT</label>
          <select
            id="ov-proj"
            value={draftFilter.projectId}
            onChange={(e) => setDraftFilter((f) => ({ ...f, projectId: e.target.value }))}
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="sf-filter-control">
          <label htmlFor="ov-person">SUBMITTED BY</label>
          <select
            id="ov-person"
            value={draftFilter.employeeId}
            onChange={(e) => setDraftFilter((f) => ({ ...f, employeeId: e.target.value }))}
          >
            <option value="">Everyone</option>
            {employees.map((emp) => (
              <option key={emp._id || emp.id} value={emp._id || emp.id}>{emp.name}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="btn btn-small btn-primary"
          onClick={() => setAppliedFilter({ ...draftFilter })}
        >
          Apply
        </button>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            const empty = { from: '', to: '', projectId: '', employeeId: '' };
            setDraftFilter(empty);
            setAppliedFilter(empty);
          }}
        >
          Clear
        </button>
        <span className="sf-filter-help">
          {isFiltered ? `${filteredExpenses.length} matching records` : 'Showing all company activity'}
        </span>
      </div>

      {/* 6 KPI Metric Cards */}
      <div className="sf-grid sf-metrics">
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">
            Team members
            <span className="sf-metric-icon sf-ic-blue"><Users size={14} /></span>
          </div>
          <div className="sf-metric-value">{employees.length}</div>
          <div className="sf-metric-note">{activeProjects.length} active project teams</div>
        </div>

        <div className="sf-card sf-metric">
          <div className="sf-metric-top">
            Active projects
            <span className="sf-metric-icon sf-ic-teal"><FolderKanban size={14} /></span>
          </div>
          <div className="sf-metric-value">{activeProjects.length}</div>
          <div className="sf-metric-note">
            {managersCount > 0 ? `Across ${managersCount} project managers` : `${projects.length} total projects`}
          </div>
        </div>

        <div className="sf-card sf-metric">
          <div className="sf-metric-top">
            Needs approval
            <span className="sf-metric-icon sf-ic-amber"><Receipt size={14} /></span>
          </div>
          <div className="sf-metric-value">{pendingExpenses.length}</div>
          <div className="sf-metric-note">{formatCurrency(pendingAmount)} submitted</div>
        </div>

        <div className="sf-card sf-metric">
          <div className="sf-metric-top">
            Documents to review
            <span className="sf-metric-icon sf-ic-amber"><FileText size={14} /></span>
          </div>
          <div className="sf-metric-value">{docsToReviewCount}</div>
          <div className="sf-metric-note">Receipts or bills attached</div>
        </div>

        <div className="sf-card sf-metric">
          <div className="sf-metric-top">
            Project spend
            <span className="sf-metric-icon sf-ic-green"><Check size={14} /></span>
          </div>
          <div className="sf-metric-value">{formatCurrency(approvedSpend)}</div>
          <div className="sf-metric-note">of {formatCurrency(totalBudget)} approved budget</div>
        </div>

        <div className="sf-card sf-metric">
          <div className="sf-metric-top">
            Customer due
            <span className="sf-metric-icon sf-ic-blue">₹</span>
          </div>
          <div className="sf-metric-value">{formatCurrency(invoiceStats.outstanding)}</div>
          <div className="sf-metric-note">{formatCurrency(invoiceStats.overdueAmount)} overdue</div>
        </div>
      </div>

      {/* Middle 2-column Row: Spend Trend + Collection Progress */}
      <div className="sf-grid sf-columns">
        <div className="sf-card sf-chart-card">
          <div className="sf-card-head">
            <div>
              <div className="sf-card-title">Project spend trend</div>
              <div className="sf-card-sub">Approved expenses and purchases · last 6 months</div>
            </div>
            <select
              className="select-mini"
              value={trendProjectId}
              onChange={(e) => setTrendProjectId(e.target.value)}
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="sf-bar-chart">
            {spendTrend.map((m) => (
              <div key={m.label} className="sf-bar-group" title={`${m.label}: Supplier ${formatCurrency(m.supplier)}, Site ${formatCurrency(m.site)}`}>
                <div className="sf-bars">
                  <i className="sf-bar" style={{ height: `${m.supplierPct}%` }} />
                  <i className="sf-bar dark" style={{ height: `${m.sitePct}%` }} />
                </div>
                <span className="sf-bar-label">{m.label}</span>
              </div>
            ))}
          </div>
          <div className="sf-chart-legend">
            <span><i className="sf-legend-dot" /> Supplier bills</span>
            <span><i className="sf-legend-dot dark" /> Site expenses</span>
          </div>
        </div>

        <div className="sf-card sf-collection-card">
          <div className="sf-card-head">
            <div>
              <div className="sf-card-title">Collection progress</div>
              <div className="sf-card-sub">Invoices issued across company</div>
            </div>
            <span className={`pill ${invoiceStats.rate >= 50 || invoiceStats.totalInvoiced === 0 ? 'pill-success' : 'pill-warning'}`}>
              {invoiceStats.rate >= 50 || invoiceStats.totalInvoiced === 0 ? 'On track' : 'Needs follow-up'}
            </span>
          </div>
          <div className="sf-collection-total">{formatCurrency(invoiceStats.totalInvoiced)}</div>
          <div className="sf-collection-delta">
            {formatCurrency(invoiceStats.received)} received · {formatCurrency(invoiceStats.outstanding)} still due
          </div>
          <div className="sf-progress-row">
            <div className="sf-progress-top">
              <span>Collection rate</span>
              <strong>{invoiceStats.rate}%</strong>
            </div>
            <div className="sf-progress">
              <span style={{ width: `${Math.min(100, invoiceStats.rate)}%` }} />
            </div>
          </div>
          <div className="sf-collection-footer">
            <div className="sf-tiny-stat">
              <strong>{formatCurrency(invoiceStats.overdueAmount)}</strong>
              <span>Overdue</span>
            </div>
            <div className="sf-tiny-stat">
              <strong>{invoiceStats.partPaidCount}</strong>
              <span>Part-paid invoices</span>
            </div>
            <div className="sf-tiny-stat">
              <strong>{invoiceStats.remindersDue}</strong>
              <span>Reminders due</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 2-column Row: Recent Expense Submissions + Items Needing Attention */}
      <div className="sf-grid sf-lower-grid">
        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Recent expense submissions</h3>
            <button type="button" className="btn btn-small" onClick={() => onNavigate('expenses')}>
              View all
            </button>
          </div>
          {recentSubmissions.length === 0 ? (
            <p className="muted-text">No expense submissions match the current filter.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>RECORD</th>
                    <th>PROJECT</th>
                    <th>SUBMITTED BY</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {recentSubmissions.map((exp) => (
                    <tr key={exp._id}>
                      <td>
                        <strong>{exp.description || exp.name || exp.category}</strong>
                        <div className="muted-text small-text">{exp.recordType || exp.category}</div>
                      </td>
                      <td>{exp.projectId?.name || '—'}</td>
                      <td>{exp.employeeId?.name || exp.employeeId?.email || '—'}</td>
                      <td><strong>{formatCurrency(exp.amount, exp.currency)}</strong></td>
                      <td>
                        <span
                          className={`pill ${
                            exp.status === 'approved'
                              ? 'pill-success'
                              : exp.status === 'rejected'
                                ? 'pill-danger'
                                : 'pill-warning'
                          }`}
                        >
                          {exp.flaggedForReview && exp.status === 'pending' ? 'Review' : exp.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => onNavigate('expenses')}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Items needing attention</h3>
            <button type="button" className="btn btn-small" onClick={() => onNavigate('followups')}>
              Open follow-ups
            </button>
          </div>
          {attentionItems.length === 0 ? (
            <p className="muted-text">All caught up! No pending reviews, reminders, or supplier bills.</p>
          ) : (
            attentionItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className="sf-doc-item"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onNavigate(item.tab)}
                >
                  <div className={`sf-doc-icon sf-ic-${item.tone}`}>
                    <Icon size={15} />
                  </div>
                  <div className="sf-doc-main">
                    <strong>{item.title}</strong>
                    <span>{item.sub}</span>
                  </div>
                  {item.rightText && <strong>{item.rightText}</strong>}
                  {item.badge && <span className={`pill ${item.badgeTone}`}>{item.badge}</span>}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add Record Modal (DB-backed) */}
      {showAddModal && (
        <div
          className="sf-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setShowAddModal(false)}
        >
          <div className="sf-modal">
            <div className="sf-modal-head">
              <h2>Add expense or payment record</h2>
              <button type="button" className="btn btn-small" onClick={() => setShowAddModal(false)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleAddRecordSubmit}>
              <div className="sf-modal-body">
                {modalError && (
                  <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                    <AlertTriangle size={14} /> {modalError}
                  </div>
                )}
                <div className="module-form-grid">
                  <div className="field">
                    <label>Record type *</label>
                    <select
                      value={recordForm.recordType}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, recordType: e.target.value }))
                      }
                    >
                      <option value="Site expense">Site expense</option>
                      <option value="Supplier bill">Supplier bill</option>
                      <option value="Customer payment">Customer payment</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Amount (₹) *</label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={recordForm.amount}
                      onChange={(e) => setRecordForm((f) => ({ ...f, amount: e.target.value }))}
                    />
                  </div>

                  {recordForm.recordType === 'Customer payment' ? (
                    <>
                      <div className="field field-span-2">
                        <label>Invoice *</label>
                        <select
                          required
                          value={recordForm.invoiceId}
                          onChange={(e) =>
                            setRecordForm((f) => ({ ...f, invoiceId: e.target.value }))
                          }
                        >
                          <option value="">Select open invoice...</option>
                          {invoices
                            .filter((i) => ['issued', 'partially_paid', 'overdue'].includes(i.status))
                            .map((inv) => (
                              <option key={inv._id} value={inv._id}>
                                {inv.invoiceNumber} · {inv.customerSnapshot?.name || inv.customerId?.name || 'Customer'} (Bal: {formatCurrency(inv.outstandingAmount, inv.currency)})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="field">
                        <label>UTR / Reference</label>
                        <input
                          type="text"
                          value={recordForm.referenceNumber}
                          onChange={(e) =>
                            setRecordForm((f) => ({ ...f, referenceNumber: e.target.value }))
                          }
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="field">
                        <label>Project *</label>
                        <select
                          required
                          value={recordForm.projectId}
                          onChange={(e) =>
                            setRecordForm((f) => ({ ...f, projectId: e.target.value }))
                          }
                        >
                          <option value="">Select project...</option>
                          {projects.map((p) => (
                            <option key={p._id} value={p._id}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label>Category *</label>
                        <input
                          type="text"
                          required
                          value={recordForm.category}
                          onChange={(e) =>
                            setRecordForm((f) => ({ ...f, category: e.target.value }))
                          }
                        />
                      </div>
                    </>
                  )}

                  <div className="field">
                    <label>Date *</label>
                    <input
                      type="date"
                      required
                      value={recordForm.expenseDate}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, expenseDate: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Payment method</label>
                    <select
                      value={recordForm.paymentType}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, paymentType: e.target.value }))
                      }
                    >
                      <option value="UPI / GPay">UPI / GPay</option>
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Card">Card</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="field field-span-2">
                    <label>Description / Notes *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Cement purchase for foundation"
                      value={recordForm.description}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, description: e.target.value }))
                      }
                    />
                  </div>
                  {recordForm.recordType !== 'Customer payment' && (
                    <div className="field field-span-2">
                      <label>Receipt / Bill Proof (optional, verified by Gemini)</label>
                      <label className="btn btn-small">
                        <Upload size={13} /> {proofFile ? proofFile.name : 'Choose photo or PDF'}
                        <input
                          type="file"
                          className="sr-only"
                          accept=".pdf,.jpg,.jpeg,.png,.webp"
                          onChange={(e) => handleProofChange(e.target.files?.[0] || null)}
                        />
                      </label>
                      {verifying && <span className="muted-text small-text">Verifying amount...</span>}
                      {proofStatus?.matches && (
                        <span className="proof-verify-ok">
                          Verified: {formatCurrency(proofStatus.detectedAmount, proofStatus.currency)}
                        </span>
                      )}
                      {proofStatus && !proofStatus.matches && (
                        <span className="proof-verify-error">
                          {proofStatus.error || 'Proof amount does not match entered amount.'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="sf-modal-foot">
                <button type="button" className="btn" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy || verifying}>
                  {busy ? 'Saving...' : 'Submit record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
