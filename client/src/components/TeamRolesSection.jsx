import { useMemo, useState } from 'react';
import { Plus, Shield, Users, X } from 'lucide-react';
import { inviteTeamMember, updateTeamMember } from '../api/client.js';

const WORKSPACE_ROLES = ['Administrator', 'Accounts', 'Project manager', 'Site staff'];

export function TeamRolesSection({ users = [], projects = [], onRefresh, onToast }) {
  const [roleFilter, setRoleFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    workspaceRole: 'Site staff',
    projectIds: []
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const enrichedUsers = useMemo(() => {
    return users.map((u) => {
      const uid = String(u._id || u.id);
      const workspaceRole =
        u.workspaceRole ||
        (u.role === 'admin' ? 'Administrator' : u.role === 'accounts' ? 'Accounts' : 'Site staff');
      const status = u.status || (u.isActive === false ? 'Inactive' : 'Active');
      const assignedProjects = projects.filter((p) =>
        (p.assignedEmployees || []).some((e) => String(e._id || e) === uid)
      );
      return { ...u, uid, workspaceRole, status, assignedProjects };
    });
  }, [users, projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedUsers.filter((u) => {
      if (roleFilter && u.workspaceRole !== roleFilter) return false;
      if (statusFilter && u.status !== statusFilter) return false;
      if (projectFilter && !u.assignedProjects.some((p) => String(p._id) === projectFilter)) {
        return false;
      }
      if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [enrichedUsers, roleFilter, statusFilter, projectFilter, search]);

  const activeCount = enrichedUsers.filter((u) => u.status === 'Active').length;
  const adminCount = enrichedUsers.filter((u) => u.workspaceRole === 'Administrator').length;
  const pmCount = enrichedUsers.filter((u) => u.workspaceRole === 'Project manager').length;
  const invitedCount = enrichedUsers.filter((u) => u.status === 'Invited').length;

  async function handleInvite(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await inviteTeamMember(inviteForm);
      setShowInvite(false);
      setInviteForm({ name: '', email: '', workspaceRole: 'Site staff', projectIds: [] });
      if (onToast) onToast('Team invitation created');
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || 'Failed to invite team member');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(user, workspaceRole) {
    setBusy(true);
    setError('');
    try {
      await updateTeamMember(user.uid, { workspaceRole });
      if (onToast) onToast(`Updated ${user.name}'s role to ${workspaceRole}`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || 'Failed to update role');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="sf-page-head">
        <div>
          <h1>Team &amp; roles</h1>
          <p>Invite employees and give each role the access it needs.</p>
        </div>
        <div className="sf-head-buttons">
          <button type="button" className="btn btn-primary" onClick={() => setShowInvite(true)}>
            <Plus size={14} /> Invite team member
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="sf-grid sf-metrics-4">
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Active members <span className="sf-metric-icon sf-ic-blue"><Users size={14} /></span></div>
          <div className="sf-metric-value">{activeCount}</div>
          <div className="sf-metric-note">Across {projects.length} projects</div>
        </div>
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Admins <span className="sf-metric-icon sf-ic-teal"><Shield size={14} /></span></div>
          <div className="sf-metric-value">{adminCount}</div>
          <div className="sf-metric-note">Business owner &amp; accounts</div>
        </div>
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Project managers</div>
          <div className="sf-metric-value">{pmCount}</div>
          <div className="sf-metric-note">Project-scoped access</div>
        </div>
        <div className="sf-card sf-metric">
          <div className="sf-metric-top">Invitations pending</div>
          <div className="sf-metric-value">{invitedCount}</div>
          <div className="sf-metric-note">Awaiting employee setup</div>
        </div>
      </div>

      <div className="sf-filter-strip">
        <div className="sf-filter-control">
          <label>ROLE</label>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All roles</option>
            {WORKSPACE_ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
        <div className="sf-filter-control">
          <label>PROJECT</label>
          <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="sf-filter-control">
          <label>STATUS</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="Active">Active</option>
            <option value="Invited">Invited</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
        <div className="sf-filter-control">
          <label>SEARCH</label>
          <input
            type="text"
            placeholder="Search name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="sf-filter-help">Filter team access by role, project and invitation status.</span>
      </div>

      <div className="sf-grid sf-lower-grid">
        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Company employees ({filtered.length})</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Team Member</th>
                  <th>Role</th>
                  <th>Assigned Projects</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.uid}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="sf-avatar">{(u.name || u.email || 'U').charAt(0).toUpperCase()}</div>
                        <div>
                          <strong>{u.name}</strong>
                          <div className="muted-text small-text">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <select
                        value={u.workspaceRole}
                        disabled={busy}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                      >
                        {WORKSPACE_ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {u.workspaceRole === 'Administrator' || u.workspaceRole === 'Accounts'
                        ? 'All projects'
                        : u.assignedProjects.length
                          ? u.assignedProjects.map((p) => p.name).join(', ')
                          : 'None assigned'}
                    </td>
                    <td>
                      <span
                        className={`pill ${
                          u.status === 'Active'
                            ? 'pill-success'
                            : u.status === 'Invited'
                              ? 'pill-warning'
                              : 'pill-danger'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sf-card sf-list-card">
          <div className="sf-list-header">
            <h3>Role access</h3>
            <span className="pill pill-primary">Admin controlled</span>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-main">
              <strong>Administrator</strong>
              <span>All company records, team, integrations and reports</span>
            </div>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-main">
              <strong>Accounts</strong>
              <span>Invoices, bills, payments, reports and follow-ups</span>
            </div>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-main">
              <strong>Project manager</strong>
              <span>Assigned projects, budgets and approvals</span>
            </div>
          </div>
          <div className="sf-doc-item">
            <div className="sf-doc-main">
              <strong>Site staff</strong>
              <span>Submit records for assigned projects only</span>
            </div>
          </div>
          <div className="sf-permission-note">
            <strong>Recommended:</strong> team access is invitation-based and can be limited by project. This keeps company-wide amounts and settings with authorized roles.
          </div>
        </div>
      </div>

      {showInvite && (
        <div className="sf-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowInvite(false)}>
          <div className="sf-modal">
            <div className="sf-modal-head">
              <h2>Invite team member</h2>
              <button type="button" className="btn btn-small" onClick={() => setShowInvite(false)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleInvite}>
              <div className="sf-modal-body">
                <div className="module-form-grid">
                  <div className="field field-span-2">
                    <label>Work email *</label>
                    <input
                      type="email"
                      required
                      placeholder="name@company.com"
                      value={inviteForm.email}
                      onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label>Full name</label>
                    <input
                      type="text"
                      placeholder="Optional"
                      value={inviteForm.name}
                      onChange={(e) => setInviteForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label>Role</label>
                    <select
                      value={inviteForm.workspaceRole}
                      onChange={(e) => setInviteForm((f) => ({ ...f, workspaceRole: e.target.value }))}
                    >
                      {WORKSPACE_ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="sf-modal-foot">
                <button type="button" className="btn" onClick={() => setShowInvite(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Creating...' : 'Create invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
