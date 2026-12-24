import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { getDashboardPathForRole, useAuth } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { EmployeeLoginPage } from './pages/EmployeeLoginPage.jsx';
import { AdminLoginPage } from './pages/AdminLoginPage.jsx';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';
import { AccountsDashboardPage } from './pages/AccountsDashboardPage.jsx';

export default function App() {
  const { user } = useAuth();

  const homeTarget = user ? getDashboardPathForRole(user.role) : '/employee/login';

  return (
    <div className="app-shell">
      {!user && (
        <header className="topbar">
          <Link to={homeTarget} className="brand brand-link">
            <div className="brand-icon">
              <Wallet size={20} />
            </div>
            <div>
              <h1>SpendFlow</h1>
              <p>Voice-Based Company Expense Tracker</p>
            </div>
          </Link>

          <nav className="topnav" aria-label="Primary navigation">
              <NavLink
                to="/employee/login"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Employee Login
              </NavLink>
              <NavLink
                to="/admin/login"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Admin Login
              </NavLink>
          </nav>
        </header>
      )}

      <main className={`main-container${user?.role === 'admin' ? ' admin-main-container' : user?.role === 'employee' ? ' employee-main-container' : user?.role === 'accounts' ? ' accounts-main-container' : ''}`}>
        <Routes>
          <Route path="/" element={<Navigate to={homeTarget} replace />} />
          <Route path="/employee/login" element={<EmployeeLoginPage />} />
          <Route path="/login" element={<EmployeeLoginPage />} />
          <Route path="/employee/register" element={<Navigate to="/employee/login" replace />} />
          <Route path="/register" element={<Navigate to="/employee/login" replace />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/accounts/login" element={<Navigate to="/employee/login" replace />} />
          <Route
            path="/employee/dashboard"
            element={
              <ProtectedRoute allowedRole="employee" loginPath="/employee/login">
                <EmployeeDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRole="admin" loginPath="/admin/login">
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/accounts/dashboard"
            element={
              <ProtectedRoute allowedRole="accounts" loginPath="/employee/login">
                <AccountsDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to={homeTarget} replace />} />
        </Routes>
      </main>
    </div>
  );
}
