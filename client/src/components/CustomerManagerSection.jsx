import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Edit3, Plus, Search, Trash2, Users, X } from 'lucide-react';
import {
  createCustomer,
  deleteCustomer,
  fetchCustomers,
  updateCustomer
} from '../api/client.js';
import { SortableTableHeader, TablePagination } from './TableControls.jsx';
import { sortRows } from '../utils/table.js';

const EMPTY_FORM = {
  name: '',
  code: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  gstNumber: '',
  notes: '',
  status: 'active',
  assignedEmployees: []
};

export function CustomerManagerSection({ employees = [], isAdmin = false, onChanged }) {
  const [customers, setCustomers] = useState([]);
  const [filters, setFilters] = useState({
    name: '',
    code: '',
    contactPerson: '',
    email: '',
    phone: '',
    gstNumber: ''
  });
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'name', direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCustomers({ status: statusFilter });
      setCustomers(res.customers || []);
    } catch (err) {
      setError(err.message || 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const list = customers.filter((customer) =>
      Object.entries(filters).every(([key, value]) => {
        const query = value.trim().toLowerCase();
        return !query || String(customer[key] || '').toLowerCase().includes(query);
      })
    );
    return sortRows(list, sort, (row, key) => row[key] || '');
  }, [customers, filters, sort]);

  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  function startCreate() {
    setEditingId('');
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError('');
    setNotice('');
  }

  function startEdit(customer) {
    setEditingId(customer._id);
    setForm({
      name: customer.name || '',
      code: customer.code || '',
      contactPerson: customer.contactPerson || '',
      email: customer.email || '',
      phone: customer.phone || '',
      address: customer.address || '',
      gstNumber: customer.gstNumber || '',
      notes: customer.notes || '',
      status: customer.status || 'active',
      assignedEmployees: (customer.assignedEmployees || []).map((e) => String(e._id || e))
    });
    setShowForm(true);
    setError('');
    setNotice('');
  }

  function toggleEmp(empId) {
    setForm((prev) => ({
      ...prev,
      assignedEmployees: prev.assignedEmployees.includes(empId)
        ? prev.assignedEmployees.filter((id) => id !== empId)
        : [...prev.assignedEmployees, empId]
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (editingId) {
        await updateCustomer(editingId, form);
        setNotice('Customer updated successfully.');
      } else {
        await createCustomer(form);
        setNotice('Customer created successfully.');
      }
      setShowForm(false);
      setEditingId('');
      setForm(EMPTY_FORM);
      await load();
      if (onChanged) await onChanged();
    } catch (err) {
      setError(err.message || 'Failed to save customer');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(customer) {
    if (!window.confirm(`Deactivate and archive customer "${customer.name}"?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await deleteCustomer(customer._id);
      setNotice(`Customer "${customer.name}" archived.`);
      await load();
      if (onChanged) await onChanged();
    } catch (err) {
      setError(err.message || 'Failed to archive customer');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Building2 size={18} />
          Customers ({customers.length})
        </h2>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={startCreate}>
            <Plus size={15} /> Add Customer
          </button>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {showForm && isAdmin && (
        <form className="subpanel-form module-form" onSubmit={handleSubmit}>
          <div className="card-header">
            <h3>{editingId ? 'Edit Customer' : 'New Customer'}</h3>
            <button type="button" className="btn btn-small" onClick={() => setShowForm(false)}>
              <X size={14} /> Cancel
            </button>
          </div>
          <div className="module-form-grid">
            <div className="field">
              <label>Customer Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="ABC Technologies Pvt Ltd"
              />
            </div>
            <div className="field">
              <label>Customer Code</label>
              <input
                type="text"
                disabled={Boolean(editingId)}
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="Auto-generated if blank"
              />
            </div>
            <div className="field">
              <label>Contact Person</label>
              <input
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>GST / Tax ID</label>
              <input
                type="text"
                value={form.gstNumber}
                onChange={(e) => setForm((f) => ({ ...f, gstNumber: e.target.value.toUpperCase() }))}
                placeholder="Optional"
              />
            </div>
            <div className="field field-span-2">
              <label>Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="field">
              <label>Notes</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
          </div>

          {employees.length > 0 && (
            <div className="field">
              <label>
                <Users size={13} /> Assigned Employees (controls employee visibility for quotations/invoices)
              </label>
              <div className="checkbox-list checkbox-grid">
                {employees.map((emp) => {
                  const id = String(emp._id || emp.id);
                  return (
                    <label key={id} className="checkbox-item">
                      <input
                        type="checkbox"
                        checked={form.assignedEmployees.includes(id)}
                        onChange={() => toggleEmp(id)}
                      />
                      <span>{emp.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="btn-row">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving...' : editingId ? 'Update Customer' : 'Create Customer'}
            </button>
          </div>
        </form>
      )}

      <div className="filter-bar customer-filter-grid">
        <div className="field">
          <label htmlFor="customer-filter-name"><Search size={12} /> Customer Name</label>
          <input
            id="customer-filter-name"
            type="search"
            placeholder="Filter by name"
            value={filters.name}
            onChange={(e) => {
              setFilters((current) => ({ ...current, name: e.target.value }));
              setPage(1);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="customer-filter-code">Customer Code</label>
          <input
            id="customer-filter-code"
            type="search"
            placeholder="Filter by code"
            value={filters.code}
            onChange={(e) => {
              setFilters((current) => ({ ...current, code: e.target.value }));
              setPage(1);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="customer-filter-contact">Contact Person</label>
          <input
            id="customer-filter-contact"
            type="search"
            placeholder="Filter by contact person"
            value={filters.contactPerson}
            onChange={(e) => {
              setFilters((current) => ({ ...current, contactPerson: e.target.value }));
              setPage(1);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="customer-filter-email">Email</label>
          <input
            id="customer-filter-email"
            type="search"
            placeholder="Filter by email"
            value={filters.email}
            onChange={(e) => {
              setFilters((current) => ({ ...current, email: e.target.value }));
              setPage(1);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="customer-filter-phone">Phone</label>
          <input
            id="customer-filter-phone"
            type="search"
            placeholder="Filter by phone"
            value={filters.phone}
            onChange={(e) => {
              setFilters((current) => ({ ...current, phone: e.target.value }));
              setPage(1);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="customer-filter-gst">GSTIN / Tax ID</label>
          <input
            id="customer-filter-gst"
            type="search"
            placeholder="Filter by GSTIN"
            value={filters.gstNumber}
            onChange={(e) => {
              setFilters((current) => ({ ...current, gstNumber: e.target.value }));
              setPage(1);
            }}
          />
        </div>
        {isAdmin && (
          <div className="field">
            <label htmlFor="customer-filter-status">Status</label>
            <select
              id="customer-filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        )}
      </div>
      {Object.values(filters).some(Boolean) && (
        <div className="customer-filter-actions">
          <span className="muted-text">{filtered.length} customer{filtered.length === 1 ? '' : 's'} match these filters</span>
          <button type="button" className="btn btn-small" onClick={() => {
            setFilters({ name: '', code: '', contactPerson: '', email: '', phone: '', gstNumber: '' });
            setPage(1);
          }}>
            Clear filters
          </button>
        </div>
      )}

      {!loading && filtered.length === 0 ? (
        <p className="muted-text">No customers found.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <SortableTableHeader label="Customer" sortKey="name" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <SortableTableHeader label="Code" sortKey="code" sort={sort} onSort={(k) => setSort((s) => ({ key: k, direction: s.key === k && s.direction === 'asc' ? 'desc' : 'asc' }))} />
                <th>Contact</th>
                <th>GST / Tax ID</th>
                <th>Assigned Employees</th>
                <th>Status</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c._id}>
                  <td>
                    <strong>{c.name}</strong>
                    {c.address && <div className="muted-text small-text">{c.address}</div>}
                  </td>
                  <td>{c.code}</td>
                  <td>
                    <div>{c.contactPerson || '—'}</div>
                    <div className="muted-text small-text">{[c.email, c.phone].filter(Boolean).join(' • ')}</div>
                  </td>
                  <td>{c.gstNumber || '—'}</td>
                  <td>
                    {(c.assignedEmployees || []).length
                      ? c.assignedEmployees.map((e) => e.name || e.email).join(', ')
                      : 'Admin only'}
                  </td>
                  <td>
                    <span className={`pill ${c.status === 'active' ? 'pill-success' : 'pill-warning'}`}>
                      {c.status}
                    </span>
                  </td>
                  {isAdmin && (
                    <td>
                      <div className="btn-row">
                        <button type="button" className="btn btn-small" onClick={() => startEdit(c)}>
                          <Edit3 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon-danger"
                          disabled={busy}
                          onClick={() => handleDelete(c)}
                          title="Archive customer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered.length > 0 && (
        <TablePagination
          page={page}
          setPage={setPage}
          pageSize={pageSize}
          setPageSize={setPageSize}
          totalItems={filtered.length}
        />
      )}
    </section>
  );
}
