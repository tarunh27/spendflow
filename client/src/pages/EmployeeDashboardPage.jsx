import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  FileAudio,
  Filter,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  Mic,
  Receipt
} from 'lucide-react';
import {
  fetchAssignedProjects,
  fetchCompanySettings,
  fetchEmployeeExpenses
} from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { VoiceExpenseSection } from '../components/VoiceExpenseSection.jsx';
import { ManualExpenseSection } from '../components/ManualExpenseSection.jsx';
import { SortableTableHeader, TablePagination } from '../components/TableControls.jsx';
import { formatCurrency, formatDate } from '../utils/format.js';
import { sortRows } from '../utils/table.js';
import { DashboardSidebar } from '../components/DashboardSidebar.jsx';
import { DashboardEmptyState, DashboardLoading, MiniBarChart, StatCard } from '../components/DashboardWidgets.jsx';

const EMPLOYEE_SECTIONS = [
  { label: 'Workspace', items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { label: 'Expenses', items: [{ id: 'submit', label: 'Add Expense (Voice / Manual)', icon: Mic }, { id: 'expenses', label: 'My Expenses', icon: Receipt }] },
  { label: 'Projects', items: [{ id: 'projects', label: 'My Projects', icon: FolderKanban }, { id: 'help', label: 'Help & Support', icon: HelpCircle }] }
];

export function EmployeeDashboardPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [projects, setProjects] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [supportInfo, setSupportInfo] = useState({ businessName: 'SpendFlow', supportEmail: '' });
  const [summary, setSummary] = useState({
    pendingAmount: 0,
    rejectedAmount: 0
  });
  const [sort, setSort] = useState({ key: '', direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [filters, setFilters] = useState({
    projectId: 'all',
    category: '',
    status: 'all',
    startDate: '',
    endDate: ''
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const [projRes, expRes, setRes] = await Promise.all([
        fetchAssignedProjects(),
        fetchEmployeeExpenses(activeFilters),
        fetchCompanySettings().catch(() => ({ settings: null }))
      ]);
      setProjects(projRes.projects || []);
      setExpenses(expRes.expenses || []);
      if (setRes.settings) {
        setSupportInfo({
          businessName: setRes.settings.businessName || 'SpendFlow',
          supportEmail: setRes.settings.supportEmail || ''
        });
      }
      setSummary(
        expRes.summary || {
          pendingAmount: 0,
          rejectedAmount: 0
        }
      );
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadDashboard(filters);
  }, [loadDashboard, filters]);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  useEffect(() => {
    setPage((current) => Math.min(current, Math.max(1, Math.ceil(expenses.length / pageSize))));
  }, [expenses.length, pageSize]);

  const categories = useMemo(() => {
    const set = new Set(expenses.map((e) => e.category).filter(Boolean));
    return Array.from(set);
  }, [expenses]);

  const visibleExpenses = useMemo(() => {
    const sorted = sortRows(expenses, sort, (expense, key) => {
      const date = expense.expenseDate || expense.createdAt;
      const values = {
        date: date ? new Date(date).getTime() : null,
        project: expense.projectId?.name || '',
        category: expense.category || '',
        description: expense.description || expense.name || '',
        amount: Number(expense.amount) || 0,
        proof: expense.proofRemovedAt
          ? 'Proof removed after approval'
          : expense.proofFilename
            ? expense.proofCleanupPending
              ? 'Proof uploaded (cleanup pending)'
              : 'Proof uploaded'
            : 'Proof not uploaded',
        status: expense.status || ''
      };
      return values[key];
    });
    return sorted.slice((page - 1) * pageSize, page * pageSize);
  }, [expenses, sort, page, pageSize]);

  const approvedAmount = useMemo(
    () => expenses.filter((expense) => expense.status === 'approved')
      .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0),
    [expenses]
  );
  const expenseStatusData = useMemo(
    () => ['pending', 'approved', 'rejected'].map((status) => ({
      label: status.charAt(0).toUpperCase() + status.slice(1),
      value: expenses.filter((expense) => expense.status === status).length
    })),
    [expenses]
  );
  const recentExpenses = useMemo(
    () => [...expenses]
      .sort((left, right) => new Date(right.expenseDate || right.createdAt || 0) - new Date(left.expenseDate || left.createdAt || 0))
      .slice(0, 5),
    [expenses]
  );

  function handleSort(key) {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc'
    }));
    setPage(1);
  }

  const pageTitle = EMPLOYEE_SECTIONS.flatMap((section) => section.items).find((item) => item.id === activeTab)?.label || 'Dashboard';
  const pendingCount = expenses.filter((expense) => expense.status === 'pending').length;
  const approvedCount = expenses.filter((expense) => expense.status === 'approved').length;
  const rejectedCount = expenses.filter((expense) => expense.status === 'rejected').length;

  return (
    <div className="portal-dashboard-layout">
      <DashboardSidebar sections={EMPLOYEE_SECTIONS} activeItem={activeTab} onSelect={setActiveTab} user={user} />
      <div className="portal-dashboard-content">
        <header className="dashboard-page-heading">
          <div>
            <h1>{activeTab === 'dashboard' ? `Welcome back, ${user?.name || 'there'}` : pageTitle}</h1>
            <p>{activeTab === 'dashboard' ? 'Your expense activity and assigned projects at a glance.' : `Review your ${pageTitle.toLowerCase()} and keep work moving.`}</p>
          </div>
          <span className="portal-role-badge">{user?.department || 'Employee'}</span>
        </header>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {loading && activeTab === 'dashboard' && <DashboardLoading label="Loading your workspace..." />}

        {activeTab === 'dashboard' && !loading && !error && (
          <>
            <div className="dashboard-stat-grid">
              <StatCard label="Pending Approval" value={formatCurrency(summary.pendingAmount)} icon={FileAudio} tone="amber" footnote={`${pendingCount} expense${pendingCount === 1 ? '' : 's'} in review`} />
              <StatCard label="Approved Expenses" value={formatCurrency(approvedAmount)} icon={Receipt} tone="green" footnote={`${approvedCount} approved`} />
              <StatCard label="Rejected Expenses" value={formatCurrency(summary.rejectedAmount)} icon={BarChart3} tone="rose" footnote={`${rejectedCount} need attention`} />
              <StatCard label="Assigned Projects" value={projects.length} icon={FolderKanban} tone="blue" />
            </div>

            <div className="dashboard-chart-grid employee-overview-grid">
              <MiniBarChart
                title="Expense status"
                description="Your submitted expenses by current status"
                data={expenseStatusData}
                formatValue={(value) => value}
              />
              <section className="dashboard-chart-card">
                <div className="dashboard-chart-heading">
                  <div><h3>Quick action</h3><p>Capture and submit a business expense by voice.</p></div>
                </div>
                <div className="employee-quick-action">
                  <span className="employee-quick-icon"><Mic size={21} /></span>
                  <div><strong>AI voice expense submission</strong><p>Speak naturally. AI prepares an expense draft for you to review before submitting.</p></div>
                  <button type="button" className="btn btn-primary" onClick={() => setActiveTab('submit')}>Start submission</button>
                </div>
              </section>
            </div>

            <div className="dashboard-activity-grid employee-activity-grid">
              <section className="dashboard-panel">
                <div className="dashboard-panel-heading"><h2>Recent Expenses</h2><button type="button" className="btn btn-small" onClick={() => setActiveTab('expenses')}>View all</button></div>
                {recentExpenses.length ? (
                  <div className="dashboard-activity-list">
                    {recentExpenses.map((expense) => (
                      <div className="dashboard-activity-row" key={expense._id}>
                        <span className="activity-icon"><Receipt size={16} /></span>
                        <span className="dashboard-activity-copy"><strong>{expense.description || expense.name || expense.category || 'Expense'}</strong><small>{expense.projectId?.name || 'No project'} · {formatDate(expense.expenseDate)}</small></span>
                        <strong className="activity-amount">{formatCurrency(expense.amount, expense.currency)}</strong>
                        <span className={`pill ${expense.status === 'approved' ? 'pill-success' : expense.status === 'rejected' ? 'pill-danger' : 'pill-warning'}`}>{expense.status}</span>
                      </div>
                    ))}
                  </div>
                ) : <DashboardEmptyState title="No expenses submitted yet" description="Use Voice Expense Submission to record your first expense." />}
              </section>
              <section className="dashboard-panel">
                <div className="dashboard-panel-heading"><h2>Assigned Projects</h2><button type="button" className="btn btn-small" onClick={() => setActiveTab('projects')}>View all</button></div>
                {projects.length ? (
                  <div className="dashboard-activity-list">
                    {projects.slice(0, 5).map((project) => (
                      <div className="dashboard-activity-row" key={project._id}>
                        <span className="activity-icon"><FolderKanban size={16} /></span>
                        <span className="dashboard-activity-copy"><strong>{project.name}</strong><small>{project.code} · {project.status || 'active'}</small></span>
                      </div>
                    ))}
                  </div>
                ) : <DashboardEmptyState title="No projects assigned" description="Your assigned projects will appear here." />}
              </section>
            </div>
          </>
        )}

        {activeTab === 'submit' && (
          <>
            <VoiceExpenseSection projects={projects} onConfirmed={() => loadDashboard(filters)} />
            <ManualExpenseSection projects={projects} onCreated={() => loadDashboard(filters)} />
          </>
        )}

        {activeTab === 'expenses' && (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title"><Receipt size={18} /> My Expense Records ({expenses.length})</h2>
            </div>
            <div className="filter-bar">
              <div className="field">
                <label htmlFor="emp-filter-project"><Filter size={12} /> Project</label>
                <select id="emp-filter-project" value={filters.projectId} onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}>
                  <option value="all">All Assigned Projects</option>
                  {projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="emp-filter-status">Status</label>
                <select id="emp-filter-status" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="emp-filter-category">Category</label>
                <input id="emp-filter-category" type="text" list="emp-cat-list" placeholder="All categories" value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} />
                <datalist id="emp-cat-list">{categories.map((category) => <option key={category} value={category} />)}</datalist>
              </div>
              <div className="field">
                <label htmlFor="emp-filter-start">From Date</label>
                <input id="emp-filter-start" type="date" value={filters.startDate} onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="emp-filter-end">To Date</label>
                <input id="emp-filter-end" type="date" value={filters.endDate} onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))} />
              </div>
            </div>
            {!loading && expenses.length === 0 ? (
              <DashboardEmptyState title="No matching expense records" description="Try adjusting the filters or submit an expense by voice." />
            ) : loading ? <DashboardLoading label="Loading expense records..." /> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr>
                    <th scope="col">S. No.</th>
                    <SortableTableHeader label="Date" sortKey="date" sort={sort} onSort={handleSort} />
                    <SortableTableHeader label="Project" sortKey="project" sort={sort} onSort={handleSort} />
                    <SortableTableHeader label="Category" sortKey="category" sort={sort} onSort={handleSort} />
                    <SortableTableHeader label="Description" sortKey="description" sort={sort} onSort={handleSort} />
                    <SortableTableHeader label="Amount" sortKey="amount" sort={sort} onSort={handleSort} />
                    <SortableTableHeader label="Payment Proof" sortKey="proof" sort={sort} onSort={handleSort} />
                    <SortableTableHeader label="Status" sortKey="status" sort={sort} onSort={handleSort} />
                  </tr></thead>
                  <tbody>
                    {visibleExpenses.map((expense, index) => (
                      <tr key={expense._id}>
                        <td>{(page - 1) * pageSize + index + 1}</td>
                        <td>{formatDate(expense.expenseDate)}</td>
                        <td>{expense.projectId?.name || '—'}</td>
                        <td>{expense.category}</td>
                        <td>
                          <div>{expense.description || expense.name}</div>
                          {expense.status === 'rejected' && expense.rejectionReason && <div className="rejection-note">Reason: {expense.rejectionReason}</div>}
                        </td>
                        <td><strong>{formatCurrency(expense.amount, expense.currency)}</strong></td>
                        <td>
                          <div className="proof-history-status"><span className="muted-text">
                            {expense.proofRemovedAt ? 'Proof removed after approval' : expense.proofFilename ? expense.proofCleanupPending ? 'Proof uploaded (cleanup pending)' : 'Proof uploaded' : 'Proof not uploaded'}
                          </span></div>
                        </td>
                        <td><span className={`pill ${expense.status === 'approved' ? 'pill-success' : expense.status === 'rejected' ? 'pill-danger' : 'pill-warning'}`}>{expense.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {expenses.length > 0 && <TablePagination page={page} setPage={setPage} pageSize={pageSize} setPageSize={setPageSize} totalItems={expenses.length} />}
          </section>
        )}

        {activeTab === 'projects' && (
          <section className="card">
            <div className="card-header"><h2 className="card-title"><FolderKanban size={18} /> My Assigned Projects ({projects.length})</h2></div>
            {projects.length === 0 ? (
              <DashboardEmptyState title="No projects assigned" description="When a project is assigned to you, it will appear here." />
            ) : (
              <div className="collection-list">
                {projects.map((project) => (
                  <div key={project._id} className="collection-item">
                    <h3>{project.name} ({project.code})</h3>
                    <p>Status: {project.status || 'active'}</p>
                    <button
                      type="button"
                      className="btn btn-small btn-soft"
                      style={{ marginTop: 10 }}
                      onClick={() => setActiveTab('submit')}
                    >
                      + Record for this project
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'help' && (
          <section className="card">
            <div className="card-header"><h2 className="card-title"><HelpCircle size={18} /> Help &amp; Support</h2></div>
            <div className="sf-doc-item">
              <div className="sf-doc-icon">?</div>
              <div className="sf-doc-main">
                <strong>Expense needs correction?</strong>
                <span>Open My Expenses and review the rejection or reviewer note.</span>
              </div>
            </div>
            <div className="sf-doc-item">
              <div className="sf-doc-icon">✉</div>
              <div className="sf-doc-main">
                <strong>Accounts team ({supportInfo.businessName})</strong>
                <span>
                  {supportInfo.supportEmail
                    ? `For payment or invoice questions, contact ${supportInfo.supportEmail}`
                    : 'Contact your company administrator or accounts team for payment or invoice questions.'}
                </span>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
