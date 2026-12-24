import { useCallback, useEffect, useState } from 'react';
import { UserCog, UserPlus } from 'lucide-react';
import { createAdminUser, fetchAdminUsers, updateAdminUser } from '../api/client.js';

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'employee',
  department: 'General'
};

export function UserRoleManagementSection() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchAdminUsers();
      setUsers(result.users || []);
    } catch (err) {
      setError(err.message || 'Failed to load user accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function startEdit(user) {
    setEditingId(user.id);
    setForm({
      name: user.name || '',
      email: user.email || '',
      password: '',
      role: user.role,
      department: user.department || 'General',
      isActive: user.isActive !== false
    });
    setNotice('');
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (editingId) {
        const { password, ...userFields } = form;
        await updateAdminUser(editingId, {
          ...userFields,
          ...(password ? { password } : {})
        });
        setNotice('User account updated.');
      } else {
        await createAdminUser(form);
        setNotice('User account provisioned.');
      }
      setEditingId('');
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to save user account');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title"><UserCog size={18} /> User and Role Management</h2>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <form className="subpanel-form module-form" onSubmit={handleSubmit}>
        <h3><UserPlus size={15} /> {editingId ? 'Edit Account' : 'Provision Account'}</h3>
        <div className="module-form-grid">
          <div className="field">
            <label htmlFor="managed-user-name">Full Name</label>
            <input id="managed-user-name" required minLength="2" maxLength="100" value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor="managed-user-email">Work Email</label>
            <input id="managed-user-email" required type="email" value={form.email} onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor="managed-user-role">Role</label>
            <select id="managed-user-role" value={form.role} onChange={(event) => setForm((value) => ({ ...value, role: event.target.value }))}>
              <option value="employee">Employee</option>
              <option value="accounts">Accounts</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="managed-user-department">Department</label>
            <input id="managed-user-department" maxLength="80" value={form.department} onChange={(event) => setForm((value) => ({ ...value, department: event.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor="managed-user-password">{editingId ? 'Reset Password (optional)' : 'Initial Password'}</label>
            <input id="managed-user-password" type="password" minLength="8" maxLength="128" required={!editingId} autoComplete="new-password" value={form.password} onChange={(event) => setForm((value) => ({ ...value, password: event.target.value }))} />
          </div>
          {editingId && (
            <label className="checkbox-item">
              <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((value) => ({ ...value, isActive: event.target.checked }))} />
              <span>Account active</span>
            </label>
          )}
        </div>
        <div className="btn-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : editingId ? 'Save Account' : 'Provision Account'}</button>
          {editingId && <button type="button" className="btn" onClick={() => { setEditingId(''); setForm(EMPTY_FORM); }}>Cancel</button>}
        </div>
      </form>

      {loading ? <p className="muted-text">Loading accounts...</p> : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th /></tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>{user.role}</td>
                  <td>{user.department}</td>
                  <td>{user.isActive ? 'Active' : 'Inactive'}</td>
                  <td><button type="button" className="btn btn-small" onClick={() => startEdit(user)}>Edit</button></td>
                </tr>
              ))}
              {users.length === 0 && <tr><td colSpan="6">No user accounts found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
