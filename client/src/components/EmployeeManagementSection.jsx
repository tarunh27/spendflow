import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, Pencil, UserPlus, Users, X } from 'lucide-react';
import {
  createAdminEmployee,
  fetchAdminEmployee,
  fetchAdminEmployees,
  updateAdminEmployee
} from '../api/client.js';
import { SortableTableHeader, TablePagination } from './TableControls.jsx';
import { formatCurrency, formatDate } from '../utils/format.js';

const EMPTY_EMPLOYEE = {
  employeeId: '',
  name: '',
  email: '',
  mobileNumber: '',
  department: '',
  designation: '',
  dateOfJoining: '',
  employmentType: 'Full-time',
  reportingManager: '',
  temporaryPassword: '',
  isActive: true
};

function inputDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function EmployeeForm({ initialValue, creating, busy, onCancel, onSubmit }) {
  const [form, setForm] = useState(initialValue || EMPTY_EMPLOYEE);
  const setField = (field) => (event) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  return (
    <form className="subpanel-form module-form" onSubmit={(event) => onSubmit(event, form)}>
      <h3><BriefcaseBusiness size={16} /> {creating ? 'Employee Details' : 'Edit Employee'}</h3>
      <div className="module-form-grid">
        <div className="field">
          <label htmlFor="employee-id">Employee ID</label>
          <input id="employee-id" maxLength="30" value={form.employeeId} onChange={setField('employeeId')} placeholder="Generated if left blank" />
        </div>
        <div className="field">
          <label htmlFor="employee-name">Full Name</label>
          <input id="employee-name" required minLength="2" maxLength="100" value={form.name} onChange={setField('name')} />
        </div>
        <div className="field">
          <label htmlFor="employee-email">Email Address</label>
          <input id="employee-email" required type="email" value={form.email} onChange={setField('email')} />
        </div>
        <div className="field">
          <label htmlFor="employee-mobile">Mobile Number</label>
          <input id="employee-mobile" required maxLength="25" value={form.mobileNumber} onChange={setField('mobileNumber')} />
        </div>
        <div className="field">
          <label htmlFor="employee-department">Department</label>
          <input id="employee-department" required maxLength="80" value={form.department} onChange={setField('department')} />
        </div>
        <div className="field">
          <label htmlFor="employee-designation">Designation</label>
          <input id="employee-designation" required maxLength="100" value={form.designation} onChange={setField('designation')} />
        </div>
        <div className="field">
          <label htmlFor="employee-joining-date">Date of Joining</label>
          <input id="employee-joining-date" required type="date" value={form.dateOfJoining} onChange={setField('dateOfJoining')} />
        </div>
        <div className="field">
          <label htmlFor="employee-type">Employment Type</label>
          <select id="employee-type" required value={form.employmentType} onChange={setField('employmentType')}>
            <option>Full-time</option>
            <option>Part-time</option>
            <option>Contract</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="employee-manager">Reporting Manager</label>
          <input id="employee-manager" maxLength="120" value={form.reportingManager} onChange={setField('reportingManager')} />
        </div>
        {creating && (
          <>
            <div className="field">
              <label htmlFor="employee-temp-password">Temporary Password (optional)</label>
              <input id="employee-temp-password" type="password" autoComplete="new-password" minLength="8" maxLength="128" value={form.temporaryPassword} onChange={setField('temporaryPassword')} />
              <small>Leave blank to generate a secure one-time password.</small>
            </div>
            <div className="field">
              <label htmlFor="employee-status">Employee Status</label>
              <select id="employee-status" value={form.isActive ? 'active' : 'inactive'} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.value === 'active' }))}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </>
        )}
      </div>
      <div className="btn-row">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : creating ? 'Add Employee' : 'Save Changes'}</button>
        {onCancel && <button type="button" className="btn" onClick={onCancel}><X size={15} /> Cancel</button>}
      </div>
    </form>
  );
}

export function EmployeeManagementSection({ mode }) {
  const adding = mode === 'add';
  const [employees, setEmployees] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 });
  const [filters, setFilters] = useState({
    search: '',
    department: '',
    designation: '',
    employmentType: '',
    status: '',
    sort: 'name',
    direction: 'asc'
  });
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(!adding);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState(null);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchAdminEmployees({ ...filters, ...pagination });
      setEmployees(result.employees || []);
      setPagination((current) => ({ ...current, ...(result.pagination || {}) }));
    } catch (err) {
      setError(err.message || 'Unable to load employees.');
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.page, pagination.limit]);

  useEffect(() => {
    if (!adding && !selectedEmployee) {
      const timer = window.setTimeout(loadEmployees, 250);
      return () => window.clearTimeout(timer);
    }
  }, [adding, selectedEmployee, loadEmployees]);

  async function handleCreate(event, form) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    setCreatedCredentials(null);
    try {
      const result = await createAdminEmployee(form);
      setNotice(`${result.employee.name} was added successfully.`);
      setCreatedCredentials({
        employeeId: result.employee.employeeId,
        temporaryPassword: result.temporaryPassword
      });
    } catch (err) {
      setError(err.message || 'Unable to create employee.');
    } finally {
      setBusy(false);
    }
  }

  async function openProfile(employeeId) {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const result = await fetchAdminEmployee(employeeId);
      setSelectedEmployee(result);
      setEditing(false);
    } catch (err) {
      setError(err.message || 'Unable to load employee details.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdate(event, form) {
    event.preventDefault();
    if (!selectedEmployee?.employee?.id) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateAdminEmployee(selectedEmployee.employee.id, form);
      const result = await fetchAdminEmployee(selectedEmployee.employee.id);
      setSelectedEmployee(result);
      setEditing(false);
      setNotice('Employee details updated.');
      await loadEmployees();
    } catch (err) {
      setError(err.message || 'Unable to update employee.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(employee) {
    const nextActive = !employee.isActive;
    if (!nextActive && !window.confirm(`Deactivate ${employee.name}'s account? They will no longer be able to sign in.`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateAdminEmployee(employee.id, { isActive: nextActive });
      setNotice(`Employee account ${nextActive ? 'reactivated' : 'deactivated'}.`);
      if (selectedEmployee?.employee?.id === employee.id) {
        const result = await fetchAdminEmployee(employee.id);
        setSelectedEmployee(result);
      }
      await loadEmployees();
    } catch (err) {
      setError(err.message || 'Unable to update employee status.');
    } finally {
      setBusy(false);
    }
  }

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPagination((current) => ({ ...current, page: 1 }));
  }

  function sortBy(key) {
    setFilters((current) => ({
      ...current,
      sort: key,
      direction: current.sort === key && current.direction === 'asc' ? 'desc' : 'asc'
    }));
    setPagination((current) => ({ ...current, page: 1 }));
  }

  const employee = selectedEmployee?.employee;

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">{adding ? <><UserPlus size={18} /> Add New Employee</> : <><Users size={18} /> Company Employees</>}</h2>
        {selectedEmployee && (
          <button type="button" className="btn btn-small" onClick={() => { setSelectedEmployee(null); setEditing(false); setNotice(''); }}>
            <ArrowLeft size={15} /> Back to Employees
          </button>
        )}
      </div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      {adding && (
        <>
          <EmployeeForm key={createdCredentials?.employeeId || 'new-employee'} creating busy={busy} onSubmit={handleCreate} />
          {createdCredentials && (
            <div className="alert alert-success employee-credentials" role="status">
              <strong>Share these one-time login credentials securely. The password will not appear again.</strong>
              <div>Employee ID: <code>{createdCredentials.employeeId}</code></div>
              <div>Temporary password: <code>{createdCredentials.temporaryPassword}</code></div>
            </div>
          )}
        </>
      )}

      {!adding && selectedEmployee && employee && (
        <div className="employee-profile">
          <div className="employee-profile-heading">
            <div>
              <h3>{employee.name}</h3>
              <p className="muted-text">{employee.designation || 'Employee'} · {employee.department || 'General'}</p>
            </div>
            <div className="btn-row">
              {!editing && <button type="button" className="btn btn-small" onClick={() => setEditing(true)}><Pencil size={14} /> Edit Employee</button>}
              <button type="button" className="btn btn-small" disabled={busy} onClick={() => toggleStatus(employee)}>
                {employee.isActive ? 'Deactivate Account' : 'Reactivate Account'}
              </button>
            </div>
          </div>

          {editing ? (
            <EmployeeForm
              key={employee.id}
              initialValue={{
                employeeId: employee.employeeId || '',
                name: employee.name || '',
                email: employee.email || '',
                mobileNumber: employee.mobileNumber || '',
                department: employee.department || '',
                designation: employee.designation || '',
                dateOfJoining: inputDate(employee.dateOfJoining),
                employmentType: employee.employmentType || 'Full-time',
                reportingManager: employee.reportingManager || ''
              }}
              busy={busy}
              onCancel={() => setEditing(false)}
              onSubmit={handleUpdate}
            />
          ) : (
            <>
              <div className="employee-details-grid">
                <div><span>Employee ID</span><strong>{employee.employeeId || '—'}</strong></div>
                <div><span>Email</span><strong>{employee.email}</strong></div>
                <div><span>Mobile Number</span><strong>{employee.mobileNumber || '—'}</strong></div>
                <div><span>Department</span><strong>{employee.department || '—'}</strong></div>
                <div><span>Designation</span><strong>{employee.designation || '—'}</strong></div>
                <div><span>Date of Joining</span><strong>{formatDate(employee.dateOfJoining)}</strong></div>
                <div><span>Employment Type</span><strong>{employee.employmentType || '—'}</strong></div>
                <div><span>Reporting Manager</span><strong>{employee.reportingManager || '—'}</strong></div>
                <div><span>Account Status</span><strong>{employee.isActive ? 'Active' : 'Inactive'}</strong></div>
              </div>
              <div className="employee-expense-summary">
                <h3>Expense Management</h3>
                <div className="status-grid">
                  <div className="status-tile"><div className="status-label">Expenses</div><div className="status-value">{selectedEmployee.expenseSummary?.totalCount || 0}</div></div>
                  <div className="status-tile"><div className="status-label">Pending</div><div className="status-value">{selectedEmployee.expenseSummary?.pendingCount || 0}</div></div>
                  <div className="status-tile"><div className="status-label">Approved</div><div className="status-value">{selectedEmployee.expenseSummary?.approvedCount || 0}</div></div>
                  <div className="status-tile"><div className="status-label">Total Submitted</div><div className="status-value">{formatCurrency(selectedEmployee.expenseSummary?.totalAmount)}</div></div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {!adding && !selectedEmployee && (
        <>
          <div className="employee-filter-grid">
            <div className="field">
              <label htmlFor="employee-search">Search</label>
              <input id="employee-search" value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder="Name, employee ID, or email" />
            </div>
            <div className="field">
              <label htmlFor="employee-department-filter">Department</label>
              <input id="employee-department-filter" value={filters.department} onChange={(event) => updateFilter('department', event.target.value)} placeholder="Filter department" />
            </div>
            <div className="field">
              <label htmlFor="employee-designation-filter">Designation</label>
              <input id="employee-designation-filter" value={filters.designation} onChange={(event) => updateFilter('designation', event.target.value)} placeholder="Filter designation" />
            </div>
            <div className="field">
              <label htmlFor="employee-type-filter">Employment Type</label>
              <select id="employee-type-filter" value={filters.employmentType} onChange={(event) => updateFilter('employmentType', event.target.value)}>
                <option value="">All types</option>
                <option>Full-time</option>
                <option>Part-time</option>
                <option>Contract</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="employee-status-filter">Status</label>
              <select id="employee-status-filter" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          {loading ? <p className="muted-text">Loading employees...</p> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee ID</th>
                    <SortableTableHeader label="Employee Name" sortKey="name" sort={{ key: filters.sort, direction: filters.direction }} onSort={() => sortBy('name')} />
                    <th>Email</th>
                    <th>Mobile Number</th>
                    <th>Department</th>
                    <th>Designation</th>
                    <SortableTableHeader label="Date of Joining" sortKey="dateOfJoining" sort={{ key: filters.sort, direction: filters.direction }} onSort={() => sortBy('dateOfJoining')} />
                    <th>Reporting Manager</th>
                    <th>Employment Type</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((item) => (
                    <tr key={item.id} onClick={() => openProfile(item.id)} className="employee-row" tabIndex="0" onKeyDown={(event) => { if (event.key === 'Enter') openProfile(item.id); }}>
                      <td>{item.employeeId || '—'}</td>
                      <td><strong>{item.name}</strong></td>
                      <td>{item.email}</td>
                      <td>{item.mobileNumber || '—'}</td>
                      <td>{item.department || '—'}</td>
                      <td>{item.designation || '—'}</td>
                      <td>{formatDate(item.dateOfJoining)}</td>
                      <td>{item.reportingManager || '—'}</td>
                      <td>{item.employmentType || '—'}</td>
                      <td>{item.isActive ? 'Active' : 'Inactive'}</td>
                      <td>
                        <button type="button" className="btn btn-small" disabled={busy} onClick={(event) => { event.stopPropagation(); toggleStatus(item); }}>
                          {item.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {employees.length === 0 && <tr><td colSpan="11" className="empty-table-cell">No employees match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination
            page={pagination.page}
            setPage={(page) => setPagination((current) => ({ ...current, page: typeof page === 'function' ? page(current.page) : page }))}
            pageSize={pagination.limit}
            setPageSize={(limit) => setPagination((current) => ({ ...current, limit }))}
            totalItems={pagination.total}
          />
        </>
      )}
    </section>
  );
}
