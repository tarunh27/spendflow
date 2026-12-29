import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Wallet, X } from 'lucide-react';
import { getLoginPathForRole, useAuth } from '../context/AuthContext.jsx';

export function DashboardSidebar({ sections, activeItem, onSelect, user }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const initials = (user?.name || 'SpendFlow')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const activeLabel = sections
    .flatMap((section) => section.items)
    .find((item) => item.id === activeItem)?.label || 'Dashboard';
  const roleLabel = user?.role === 'admin'
    ? 'Administrator'
    : user?.role === 'accounts'
      ? 'Accounts'
      : 'Employee';

  function selectItem(id) {
    onSelect(id);
    setMobileOpen(false);
  }

  function handleLogout() {
    const loginPath = getLoginPathForRole(user?.role);
    logout();
    navigate(loginPath, { replace: true });
  }

  return (
    <>
      <header className="portal-dashboard-topbar">
        <div className="portal-topbar-context">
          <button
            type="button"
            className="portal-mobile-trigger"
            onClick={() => setMobileOpen(true)}
            aria-label="Open dashboard navigation"
            aria-expanded={mobileOpen}
          >
            <Menu size={19} />
          </button>
          <span>{roleLabel} workspace</span>
          <span className="portal-topbar-separator" aria-hidden="true">/</span>
          <strong>{activeLabel}</strong>
        </div>
        <div className="portal-topbar-user">
          <span>{roleLabel}</span>
          <span className="portal-avatar" aria-hidden="true">{initials || 'SF'}</span>
        </div>
      </header>
      {mobileOpen && (
        <button
          type="button"
          className="portal-sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          aria-label="Close dashboard navigation"
        />
      )}
      <aside className={`portal-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-open' : ''}`}>
        <div className="portal-sidebar-brand">
          <div className="portal-brand-mark"><Wallet size={19} /></div>
          <div className="portal-brand-copy">
            <span className="portal-brand-name">SpendFlow</span>
            <span className="portal-brand-sub">PROJECT MONEY, CLEARLY</span>
          </div>
          <button
            type="button"
            className="portal-collapse-button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button
            type="button"
            className="portal-mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close dashboard navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="portal-sidebar-nav" aria-label="Dashboard navigation">
          {sections.map((section) => (
            <div className="portal-nav-section" key={section.label}>
              <div className="portal-nav-section-label">{section.label}</div>
              {section.items.map(({ id, label, icon: Icon, badge }) => (
                <button
                  type="button"
                  key={id}
                  className={`portal-nav-item${activeItem === id ? ' active' : ''}`}
                  onClick={() => selectItem(id)}
                  aria-current={activeItem === id ? 'page' : undefined}
                  title={collapsed ? label : undefined}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{label}</span>
                  {badge > 0 && <span className="portal-nav-badge">{badge}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="portal-sidebar-user">
          <span className="portal-avatar" aria-hidden="true">{initials || 'SF'}</span>
          <span className="portal-user-details">
            <strong>{user?.name || 'SpendFlow User'}</strong>
            <small>{user?.role === 'admin' ? 'Administrator' : user?.role === 'accounts' ? 'Accounts' : 'Employee'}</small>
          </span>
          <button
            type="button"
            className="portal-sidebar-signout"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
    </>
  );
}
