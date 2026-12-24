# SPENDFLOWS - Full Project Context

Generated for sharing project context with ChatGPT.

## Excluded Files

- `node_modules/`, `.git/`, `dist/`, `build/`, `server/uploads/`
- `package-lock.json` (generated lockfile)
- `server/.env` (excluded to protect secrets/credentials; `.env.example` files are included instead)

## Project File Tree

```text
.env.example
.gitignore
.vscode/settings.json
api/index.js
client/.env.example
client/index.html
client/package.json
client/src/api/client.js
client/src/App.jsx
client/src/components/ProtectedRoute.jsx
client/src/components/TableControls.jsx
client/src/components/VoiceExpenseSection.jsx
client/src/context/AuthContext.jsx
client/src/index.css
client/src/main.jsx
client/src/pages/AdminDashboardPage.jsx
client/src/pages/AdminLoginPage.jsx
client/src/pages/EmployeeDashboardPage.jsx
client/src/pages/EmployeeLoginPage.jsx
client/src/pages/EmployeeRegisterPage.jsx
client/src/utils/excelExport.js
client/src/utils/format.js
client/src/utils/table.js
client/vite.config.js
package.json
README.md
server/.env.example
server/package.json
server/src/app.js
server/src/config/db.js
server/src/config/env.js
server/src/index.js
server/src/middleware/audioUpload.js
server/src/middleware/auth.js
server/src/middleware/dbReady.js
server/src/middleware/paymentProofUpload.js
server/src/models/AudioSession.js
server/src/models/Expense.js
server/src/models/Project.js
server/src/models/User.js
server/src/routes/adminRoutes.js
server/src/routes/audioExpenseRoutes.js
server/src/routes/authRoutes.js
server/src/routes/expenseRoutes.js
server/src/routes/projectRoutes.js
server/src/scripts/checkDb.js
server/src/scripts/seedAdmin.js
server/src/serverless.js
server/src/services/audioStorage.js
server/src/services/blobStorage.js
server/src/services/budgetService.js
server/src/services/geminiExpenseService.js
server/src/services/paymentProofCleanup.js
server/src/services/paymentProofStorage.js
server/src/utils/auth.js
server/tests/auth.test.js
server/tests/health.test.js
server/tests/paymentProof.test.js
server/tests/voiceWorkflow.test.js
vercel.json
```

## Full Source Files

### `.env.example`

```env
# SpendFlow Environment Variables (Reference)
# Never commit real credentials. Copy server/.env.example -> server/.env for local backend dev,
# and configure these variables in Vercel Project -> Settings -> Environment Variables.

# --- Backend & Serverless API ---
MONGODB_URI=mongodb+srv://<db-user>:<url-encoded-password>@<cluster-host>/<database>?retryWrites=true&w=majority
JWT_SECRET=change_this_to_a_long_random_secret
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_MS=60000
GEMINI_MAX_RETRIES=2
MAX_AUDIO_SIZE_MB=15
AUDIO_RETENTION_POLICY=delete_after_extract
CLIENT_URL=https://your-spendflow-app.vercel.app

# Required on Vercel for temporary audio & pending payment proof storage
BLOB_READ_WRITE_TOKEN=your_vercel_blob_read_write_token
BLOB_ACCESS=private

# --- Admin Seed Script (local / CLI only) ---
ADMIN_NAME=Your Name
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace_with_a_unique_password
ADMIN_DEPARTMENT=Management

# --- Frontend (optional; leave empty on Vercel for same-origin /api calls) ---
VITE_API_URL=
```

### `.gitignore`

```gitignore
node_modules/
dist/
.env
.env.*
!.env.example
.vercel
uploads/
*.log
```

### `.vscode/settings.json`

```json
{
    "python.terminal.useEnvFile": true
}
```

### `api/index.js`

```javascript
export { default } from '../server/src/serverless.js';
```

### `client/.env.example`

```env
VITE_API_URL=http://localhost:5000
```

### `client/index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SpendFlow – Voice-Based Company Expense Tracker</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

### `client/package.json`

```json
{
  "name": "spendflow-client",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "lucide-react": "^0.469.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^7.18.8",
    "write-excel-file": "^4.1.18"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.4",
    "vite": "^6.0.7"
  }
}
```

### `client/src/api/client.js`

```javascript
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'spendflow_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function createApiError(message, { status = 0, code = 'API_ERROR', data = {} } = {}) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.data = data;
  return error;
}

export function formatAuthError(err, fallback = 'Authentication failed') {
  const code = err?.code || err?.data?.errorCode || '';
  if (code === 'NETWORK_ERROR') {
    return 'Network request failed. Check your internet connection and try again.';
  }
  if (code === 'BACKEND_UNAVAILABLE') {
    return 'Backend server is unavailable. Make sure the SpendFlow API server is running and try again.';
  }
  if (code === 'DATABASE_RECONNECTING') {
    return 'Database is reconnecting to MongoDB Atlas. Please wait a few seconds and try again.';
  }
  if (code === 'DATABASE_UNAVAILABLE') {
    return 'Database is unavailable. Check the MongoDB connection and try again.';
  }
  if (code === 'INVALID_CREDENTIALS' || err?.status === 401) {
    return err?.message || 'Invalid email or password';
  }
  return err?.message || fallback;
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {})
  };

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers
    });
  } catch (_networkErr) {
    throw createApiError(
      'Network request failed. Check your internet connection and try again.',
      { status: 0, code: 'NETWORK_ERROR' }
    );
  }

  const rawText = await response.text().catch(() => '');
  let data = {};
  let parsedJson = false;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
      parsedJson = true;
    } catch {
      parsedJson = false;
    }
  }

  if (!response.ok) {
    if (!parsedJson && response.status >= 500) {
      throw createApiError(
        'Backend server is unavailable. Make sure the SpendFlow API server is running and try again.',
        { status: response.status, code: 'BACKEND_UNAVAILABLE' }
      );
    }

    const code =
      data.errorCode ||
      (response.status === 401 ? 'INVALID_CREDENTIALS' : response.status >= 500 ? 'SERVER_ERROR' : 'REQUEST_ERROR');

    throw createApiError(data.error || `Request failed with status ${response.status}`, {
      status: response.status,
      code,
      data
    });
  }

  return data;
}

export function fetchHealth() {
  return apiRequest('/api/health');
}

export function registerEmployee({ name, email, password, department }) {
  return apiRequest('/api/auth/employee/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, department })
  });
}

export function loginEmployee({ email, password }) {
  return apiRequest('/api/auth/employee/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

export function loginAdmin({ email, password }) {
  return apiRequest('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

export function fetchCurrentUser() {
  return apiRequest('/api/auth/me');
}

export function fetchAssignedProjects() {
  return apiRequest('/api/projects');
}

export function fetchEmployeeExpenses(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value && value !== 'all') {
      params.set(key, value);
    }
  });
  const qs = params.toString();
  return apiRequest(`/api/expenses${qs ? `?${qs}` : ''}`);
}

export function fetchExpenseDetail(expenseId) {
  return apiRequest(`/api/expenses/${expenseId}`);
}

export async function fetchExpensePaymentProof(expenseId) {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE}/api/expenses/${expenseId}/payment-proof`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }

  const disposition = response.headers.get('Content-Disposition') || '';
  const filename = disposition.match(/filename="([^"]+)"/i)?.[1] || `payment-proof-${expenseId}`;
  return {
    blob: await response.blob(),
    filename,
    mimeType: response.headers.get('Content-Type') || ''
  };
}

export async function downloadExpensePaymentProof(expenseId) {
  const { blob, filename } = await fetchExpensePaymentProof(expenseId);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function uploadAudioExpense({ file, projectId, idempotencyKey }) {
  const formData = new FormData();
  formData.append('audio', file);
  formData.append('projectId', projectId);
  if (idempotencyKey) {
    formData.append('idempotencyKey', idempotencyKey);
  }
  return apiRequest('/api/audio-expenses/upload', {
    method: 'POST',
    body: formData,
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}
  });
}

export function processAudioSession(sessionId, { forceReprocess = false } = {}) {
  return apiRequest(`/api/audio-expenses/${sessionId}/process`, {
    method: 'POST',
    body: JSON.stringify({ forceReprocess })
  });
}

export function verifyPaymentProof({ file, expectedAmount, expectedCurrency = 'INR' }) {
  const formData = new FormData();
  formData.append('proof', file);
  formData.append('expectedAmount', String(expectedAmount));
  formData.append('expectedCurrency', expectedCurrency || 'INR');
  return apiRequest('/api/audio-expenses/verify-proof', {
    method: 'POST',
    body: formData
  });
}

export function confirmAudioSession(sessionId, { expenses, confirmIdempotencyKey }) {
  const formData = new FormData();
  formData.append(
    'expenses',
    JSON.stringify(
      expenses.map((row) => ({
        category: row.category,
        description: row.description,
        amount: Number(row.amount),
        currency: row.currency,
        expenseDate: row.expenseDate,
        paymentType: row.paymentType,
        uncertain: row.uncertain,
        uncertaintyReason: row.uncertaintyReason
      }))
    )
  );
  formData.append('confirmIdempotencyKey', confirmIdempotencyKey || '');
  expenses.forEach((row, index) => {
    if (row.proofFile) {
      formData.append(`proof_${index}`, row.proofFile);
    }
  });
  return apiRequest(`/api/audio-expenses/${sessionId}/confirm`, {
    method: 'POST',
    body: formData
  });
}

export function fetchEmployeeAudioSessions() {
  return apiRequest('/api/audio-expenses');
}

export function fetchEmployeeAudioSessionDetail(sessionId) {
  return apiRequest(`/api/audio-expenses/${sessionId}`);
}

export function fetchAdminDashboard() {
  return apiRequest('/api/admin/dashboard');
}

export function fetchAdminExpenses(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value && value !== 'all') {
      params.set(key, value);
    }
  });
  const qs = params.toString();
  return apiRequest(`/api/admin/expenses${qs ? `?${qs}` : ''}`);
}

export function approveAdminExpense(expenseId, note = '') {
  return apiRequest(`/api/admin/expenses/${expenseId}/approve`, {
    method: 'PATCH',
    body: JSON.stringify({ note })
  });
}

export function rejectAdminExpense(expenseId, rejectionReason) {
  return apiRequest(`/api/admin/expenses/${expenseId}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ rejectionReason })
  });
}

export function bulkReviewAdminExpenses({ expenseIds, decision, rejectionReason = '', note = '' }) {
  return apiRequest('/api/admin/expenses/bulk-review', {
    method: 'PATCH',
    body: JSON.stringify({ expenseIds, decision, rejectionReason, note })
  });
}

export function fetchAdminAudioSessionDetail(sessionId) {
  return apiRequest(`/api/admin/audio-expenses/${sessionId}`);
}

export function createAdminProject(payload) {
  return apiRequest('/api/admin/projects', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function assignEmployeesToProject(projectId, assignedEmployees) {
  return apiRequest(`/api/admin/projects/${projectId}/assign`, {
    method: 'PATCH',
    body: JSON.stringify({ assignedEmployees })
  });
}
```

### `client/src/App.jsx`

```jsx
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { LogOut, Wallet } from 'lucide-react';
import { getDashboardPathForRole, useAuth } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { EmployeeLoginPage } from './pages/EmployeeLoginPage.jsx';
import { EmployeeRegisterPage } from './pages/EmployeeRegisterPage.jsx';
import { AdminLoginPage } from './pages/AdminLoginPage.jsx';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';

export default function App() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    const target = user?.role === 'admin' ? '/admin/login' : '/employee/login';
    logout();
    navigate(target, { replace: true });
  }

  const homeTarget = user ? getDashboardPathForRole(user.role) : '/employee/login';

  return (
    <div className="app-shell">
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
          {!user ? (
            <>
              <NavLink
                to="/employee/login"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Employee Login
              </NavLink>
              <NavLink
                to="/employee/register"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Register
              </NavLink>
              <NavLink
                to="/admin/login"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Admin Login
              </NavLink>
            </>
          ) : (
            <>
              <NavLink
                to={getDashboardPathForRole(user.role)}
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Dashboard
              </NavLink>
              <button type="button" className="btn" onClick={handleLogout}>
                <LogOut size={15} />
                Sign Out
              </button>
            </>
          )}
        </nav>
      </header>

      <main className="main-container">
        <Routes>
          <Route path="/" element={<Navigate to={homeTarget} replace />} />
          <Route path="/employee/login" element={<EmployeeLoginPage />} />
          <Route path="/login" element={<EmployeeLoginPage />} />
          <Route path="/employee/register" element={<EmployeeRegisterPage />} />
          <Route path="/register" element={<EmployeeRegisterPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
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
          <Route path="*" element={<Navigate to={homeTarget} replace />} />
        </Routes>
      </main>
    </div>
  );
}
```

### `client/src/components/ProtectedRoute.jsx`

```jsx
import { Navigate } from 'react-router-dom';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ allowedRole, loginPath, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <section className="card">
        <p className="muted-text">Verifying session...</p>
      </section>
    );
  }

  if (!user) {
    return <Navigate to={loginPath} replace />;
  }

  if (allowedRole && user.role !== allowedRole) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return children;
}
```

### `client/src/components/TableControls.jsx`

```jsx
import { ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';

export function SortableTableHeader({ label, sortKey, sort, onSort, className }) {
  const active = sort.key === sortKey;
  const Icon = active
    ? sort.direction === 'asc'
      ? ArrowUp
      : ArrowDown
    : ArrowDownUp;

  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={className}
    >
      <button
        type="button"
        className="table-sort-button"
        onClick={() => onSort(sortKey)}
        aria-label={`Sort by ${label} ${active && sort.direction === 'asc' ? 'descending' : 'ascending'}`}
      >
        {label}
        <Icon size={13} aria-hidden="true" />
      </button>
    </th>
  );
}

export function TablePagination({ page, setPage, pageSize, setPageSize, totalItems }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const firstItem = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalItems);

  return (
    <div className="table-pagination">
      <label className="table-page-size">
        Show entries
        <select
          value={pageSize}
          onChange={(event) => {
            setPageSize(Number(event.target.value));
            setPage(1);
          }}
          aria-label="Number of entries per page"
        >
          {[10, 25, 50, 100, 200, 500].map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <span className="table-page-summary">
        Showing {firstItem}–{lastItem} of {totalItems}
      </span>
      <div className="table-page-buttons">
        <button
          type="button"
          className="btn btn-small"
          onClick={() => setPage((current) => Math.max(1, current - 1))}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft size={15} /> Previous
        </button>
        <span aria-live="polite">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          disabled={page >= totalPages}
          aria-label="Next page"
        >
          Next <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}
```

### `client/src/components/VoiceExpenseSection.jsx`

```jsx
import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mic,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X
} from 'lucide-react';
import {
  confirmAudioSession,
  processAudioSession,
  uploadAudioExpense,
  verifyPaymentProof
} from '../api/client.js';
import { formatCurrency, toInputDate } from '../utils/format.js';

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const MAX_EXPENSE_COUNT = 20;
const ALLOWED_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.mp4', '.aac', '.webm', '.ogg'];
const ALLOWED_PROOF_TYPES = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};
const COMMON_CATEGORIES = ['Travel', 'Materials', 'Food', 'Lodging', 'Utilities', 'Equipment', 'Other'];

function isValidAudioFile(file) {
  if (!file) return 'Please record or select an audio file.';
  if (file.size === 0) return 'Selected audio file is empty.';
  if (file.size > MAX_AUDIO_BYTES) return 'Audio file exceeds the 15 MB size limit.';

  const baseMime = (file.type || '').split(';')[0].trim().toLowerCase();
  const ext = file.name && file.name.includes('.')
    ? `.${file.name.split('.').pop().toLowerCase()}`
    : '';

  const mimeOk =
    baseMime.startsWith('audio/') ||
    baseMime === 'video/webm';
  const extOk = ALLOWED_EXTENSIONS.includes(ext);

  if (!mimeOk && !extOk) {
    return 'Unsupported audio format. Use MP3, WAV, M4A, WebM, or OGG.';
  }
  return '';
}

function createEmptyExpenseRow() {
  return {
    category: 'Other',
    amount: '',
    currency: 'INR',
    description: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentType: 'Other',
    uncertain: false,
    uncertaintyReason: '',
    proofFile: null,
    proofPreviewUrl: '',
    proofVerifying: false,
    proofVerification: null,
    proofVerifyError: ''
  };
}

export function VoiceExpenseSection({ projects, onConfirmed }) {
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [audioFile, setAudioFile] = useState(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [processing, setProcessing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [activeSession, setActiveSession] = useState(null);
  const [draftExpenses, setDraftExpenses] = useState([]);
  const [uploadKey, setUploadKey] = useState(() => `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [confirmKey, setConfirmKey] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const proofPreviewUrlsRef = useRef(new Set());

  function revokeProofPreview(url) {
    if (!url || !proofPreviewUrlsRef.current.has(url)) return;
    URL.revokeObjectURL(url);
    proofPreviewUrlsRef.current.delete(url);
  }

  function clearProofPreviews() {
    proofPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    proofPreviewUrlsRef.current.clear();
  }

  useEffect(() => {
    if (projects.length > 0 && !projects.some((p) => String(p._id) === String(selectedProjectId))) {
      setSelectedProjectId(String(projects[0]._id));
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    return () => {
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
      if (timerRef.current) clearInterval(timerRef.current);
      clearProofPreviews();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [audioPreviewUrl]);

  function setNewAudioFile(file) {
    const validationErr = isValidAudioFile(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
    }
    setError('');
    setSuccessMessage('');
    clearProofPreviews();
    setAudioFile(file);
    setAudioPreviewUrl(URL.createObjectURL(file));
    setActiveSession(null);
    setDraftExpenses([]);
    setUploadKey(`up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  }

  async function startRecording() {
    setError('');
    setSuccessMessage('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Browser audio recording is not supported here. Please upload an MP3, WAV, M4A, or WebM file.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const ext = finalMime.includes('mp4') ? 'm4a' : finalMime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const recordedFile = new File([blob], `voice-recording-${Date.now()}.${ext}`, {
          type: finalMime
        });
        setNewAudioFile(recordedFile);
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      setError(err.message || 'Microphone access was denied or unavailable.');
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }

  function hydrateReviewState(session) {
    clearProofPreviews();
    setActiveSession(session);
    setDraftExpenses(
      (session.extractedExpenses || []).map((item) => ({
        category: item.category || 'Other',
        amount: item.amount ?? '',
        currency: item.currency || 'INR',
        description: item.description || '',
        expenseDate: toInputDate(item.expenseDate),
        paymentType: 'Other',
        uncertain: Boolean(item.uncertain),
        uncertaintyReason: item.uncertaintyReason || '',
        proofFile: null,
        proofPreviewUrl: '',
        proofVerifying: false,
        proofVerification: null,
        proofVerifyError: ''
      }))
    );
    setConfirmKey(`cfm-${session._id || session.sessionCode}-${Date.now()}`);
  }

  async function handleSubmitForAi() {
    if (!selectedProjectId) {
      setError('You must select an assigned project before submitting audio.');
      return;
    }
    const fileErr = isValidAudioFile(audioFile);
    if (fileErr) {
      setError(fileErr);
      return;
    }

    setProcessing(true);
    setError('');
    setSuccessMessage('');

    try {
      let sessionToProcess = activeSession;
      if (!sessionToProcess) {
        setStatusMessage('Uploading audio securely...');
        const uploadRes = await uploadAudioExpense({
          file: audioFile,
          projectId: selectedProjectId,
          idempotencyKey: uploadKey
        });
        sessionToProcess = uploadRes.session;
        setActiveSession(sessionToProcess);
      }

      setStatusMessage('Transcribing speech & extracting expenses with Gemini AI...');
      const processRes = await processAudioSession(sessionToProcess._id, {
        forceReprocess: sessionToProcess.status === 'failed'
      });
      hydrateReviewState(processRes.session);
      setStatusMessage('');
    } catch (err) {
      if (err.data?.session) {
        setActiveSession(err.data.session);
      }
      setStatusMessage('');
      setError(err.message || 'Failed to process audio expense.');
    } finally {
      setProcessing(false);
    }
  }

  async function handleRetryProcessing() {
    if (!activeSession?._id) return;
    setProcessing(true);
    setError('');
    setStatusMessage('Retrying AI transcription & extraction...');
    try {
      const processRes = await processAudioSession(activeSession._id, { forceReprocess: true });
      hydrateReviewState(processRes.session);
      setStatusMessage('');
    } catch (err) {
      if (err.data?.session) {
        setActiveSession(err.data.session);
      }
      setStatusMessage('');
      setError(err.message || 'Retry failed.');
    } finally {
      setProcessing(false);
    }
  }

  function updateDraftRow(index, field, value) {
    setDraftExpenses((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const updated = { ...row, [field]: value };
        if ((field === 'amount' || field === 'currency') && updated.proofVerification) {
          const detected = Number(updated.proofVerification.detectedAmount);
          const expected = Math.round(Number(updated.amount) * 100) / 100;
          const amountVisible = Boolean(updated.proofVerification.amountVisible) && Number.isFinite(detected);
          const matches = amountVisible && Number.isFinite(expected) && Math.abs(detected - expected) < 0.01;
          updated.proofVerification = {
            ...updated.proofVerification,
            expectedAmount: expected,
            matches
          };
          updated.proofVerifyError = !amountVisible
            ? 'Could not read payment amount from uploaded proof.'
            : !matches
              ? `Proof shows ${formatCurrency(detected, updated.proofVerification.currency || updated.currency)} — does not match entered ${formatCurrency(expected, updated.currency)}.`
              : '';
        }
        return updated;
      })
    );
  }

  function addDraftRow() {
    if (draftExpenses.length >= MAX_EXPENSE_COUNT) {
      setError(`You can submit up to ${MAX_EXPENSE_COUNT} expenses at a time.`);
      return;
    }
    setDraftExpenses((prev) => [...prev, createEmptyExpenseRow()]);
  }

  function removeDraftRow(index) {
    revokeProofPreview(draftExpenses[index]?.proofPreviewUrl);
    setDraftExpenses((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleProofSelection(index, file) {
    if (!file) return;
    const extension = file.name.includes('.') ? `.${file.name.split('.').pop().toLowerCase()}` : '';
    const expectedMime = ALLOWED_PROOF_TYPES[extension];
    if (!expectedMime || (file.type && file.type !== expectedMime)) {
      setError('Payment proof must be a PDF, JPG, JPEG, PNG, or WEBP file.');
      return;
    }
    if (file.size === 0 || file.size > MAX_PROOF_BYTES) {
      setError('Payment proof must be a non-empty file no larger than 10 MB.');
      return;
    }

    const rowSnapshot = draftExpenses[index];
    const expectedAmount = Number(rowSnapshot?.amount);
    if (!Number.isFinite(expectedAmount) || expectedAmount <= 0) {
      setError(`Row ${index + 1}: enter a valid amount before uploading payment proof.`);
      return;
    }

    revokeProofPreview(rowSnapshot?.proofPreviewUrl);
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
    if (previewUrl) proofPreviewUrlsRef.current.add(previewUrl);
    setError('');
    setDraftExpenses((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              proofFile: file,
              proofPreviewUrl: previewUrl,
              proofVerifying: true,
              proofVerification: null,
              proofVerifyError: ''
            }
          : row
      )
    );

    try {
      const res = await verifyPaymentProof({
        file,
        expectedAmount,
        expectedCurrency: rowSnapshot?.currency || 'INR'
      });
      const verification = res?.verification || {};
      const detected = Number(verification.detectedAmount);
      const amountVisible = Boolean(verification.amountVisible) && Number.isFinite(detected);
      setDraftExpenses((prev) =>
        prev.map((row, rowIndex) => {
          if (rowIndex !== index || row.proofFile !== file) return row;
          const currentExpected = Math.round(Number(row.amount) * 100) / 100;
          const matches = amountVisible && Number.isFinite(currentExpected) && Math.abs(detected - currentExpected) < 0.01;
          const verifyError = !amountVisible
            ? 'Could not detect a paid amount in this proof image. Please upload a clearer payment screenshot.'
            : !matches
              ? `Proof shows ${formatCurrency(detected, verification.currency || row.currency)} — does not match entered ${formatCurrency(currentExpected, row.currency)}.`
              : '';
          return {
            ...row,
            proofVerifying: false,
            proofVerification: { ...verification, expectedAmount: currentExpected, matches },
            proofVerifyError: verifyError
          };
        })
      );
    } catch (err) {
      setDraftExpenses((prev) =>
        prev.map((row, rowIndex) =>
          rowIndex === index && row.proofFile === file
            ? {
                ...row,
                proofVerifying: false,
                proofVerification: null,
                proofVerifyError: err.message || 'Could not verify payment proof amount.'
              }
            : row
        )
      );
    }
  }

  function removeProof(index) {
    revokeProofPreview(draftExpenses[index]?.proofPreviewUrl);
    setDraftExpenses((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              proofFile: null,
              proofPreviewUrl: '',
              proofVerifying: false,
              proofVerification: null,
              proofVerifyError: ''
            }
          : row
      )
    );
  }

  async function handleConfirmExpenses() {
    if (!activeSession?._id) return;
    if (draftExpenses.length === 0) {
      setError('Keep or add at least one expense item before confirming.');
      return;
    }

    for (let i = 0; i < draftExpenses.length; i += 1) {
      const row = draftExpenses[i];
      if (!row.category.trim() || !row.description.trim()) {
        setError(`Row ${i + 1}: category and description are required.`);
        return;
      }
      const amt = Number(row.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        setError(`Row ${i + 1}: enter a valid amount greater than 0.`);
        return;
      }
      if (!/^[A-Za-z]{3}$/.test(row.currency.trim())) {
        setError(`Row ${i + 1}: enter a three-letter currency code.`);
        return;
      }
      if (!row.expenseDate || Number.isNaN(new Date(row.expenseDate).getTime())) {
        setError(`Row ${i + 1}: select a valid expense date.`);
        return;
      }
      if (!row.proofFile) {
        setError(`Row ${i + 1}: payment proof is mandatory before submitting to admin.`);
        return;
      }
      if (row.proofVerifying) {
        setError(`Row ${i + 1}: please wait for payment proof verification to finish.`);
        return;
      }
      if (row.proofVerifyError || !row.proofVerification?.matches) {
        setError(
          `Row ${i + 1}: ${row.proofVerifyError || 'uploaded payment proof amount must match the expense amount.'}`
        );
        return;
      }
    }

    setConfirming(true);
    setError('');
    try {
      const res = await confirmAudioSession(activeSession._id, {
        expenses: draftExpenses.map((row) => ({
          ...row,
          amount: Number(row.amount)
        })),
        confirmIdempotencyKey: confirmKey
      });

      const savedCount = res.expenses?.length || draftExpenses.length;
      const cleanupNote = res.session?.audioDeleted
        ? 'Temporary audio file deleted.'
        : 'Audio session archived.';

      setSuccessMessage(
        `Confirmed ${savedCount} expense record(s) under session ${res.session?.sessionCode} (Pending Admin Approval). ${cleanupNote}`
      );
      setActiveSession(null);
      clearProofPreviews();
      setDraftExpenses([]);
      setAudioFile(null);
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
        setAudioPreviewUrl('');
      }
      if (onConfirmed) {
        await onConfirmed();
      }
    } catch (err) {
      setError(err.message || 'Failed to confirm expenses.');
    } finally {
      setConfirming(false);
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Mic size={18} />
          Voice Expense Submission (Tamil / Tanglish / English)
        </h2>
      </div>

      {projects.length === 0 ? (
        <div className="alert alert-warning">
          You are not assigned to any active projects yet. Ask an administrator to assign you to a project before submitting voice expenses.
        </div>
      ) : (
        <>
          <div className="voice-controls-grid">
            <div className="field">
              <label htmlFor="voice-project-select">Assigned Project</label>
              <select
                id="voice-project-select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                disabled={processing || confirming || activeSession?.status === 'extracted'}
              >
                {projects.map((project) => (
                  <option key={project._id} value={project._id}>
                    {project.name} ({project.code}) — Remaining {formatCurrency(project.remainingBudget)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Record Audio (max 15 MB)</label>
              <div className={`voice-mic-stage${isRecording ? ' is-recording' : ''}`}>
                <div className="voice-wave-backdrop" aria-hidden="true">
                  <span className="wave-bar wave-bar-1" />
                  <span className="wave-bar wave-bar-2" />
                  <span className="wave-bar wave-bar-3" />
                  <span className="wave-bar wave-bar-4" />
                  <span className="wave-bar wave-bar-5" />
                  <span className="wave-bar wave-bar-6" />
                  <span className="wave-bar wave-bar-7" />
                </div>
                <button
                  type="button"
                  className={`voice-mic-circle${isRecording ? ' is-recording' : ''}`}
                  onClick={isRecording ? stopRecording : startRecording}
                  disabled={!isRecording && (processing || confirming)}
                  aria-label={
                    isRecording
                      ? `Stop recording (${recordingSeconds}s)`
                      : 'Start voice expense recording'
                  }
                  title={isRecording ? 'Click to stop recording' : 'Click to record audio'}
                >
                  {isRecording ? (
                    <Square size={26} fill="currentColor" />
                  ) : (
                    <Mic size={30} strokeWidth={2.3} />
                  )}
                  <span className="voice-mic-badge" aria-hidden="true">
                    <Volume2 size={14} />
                  </span>
                </button>
                <span className="voice-mic-hint">
                  {isRecording
                    ? `Recording (${recordingSeconds}s) — Tap icon to stop`
                    : 'Tap mic to record'}
                </span>
              </div>
            </div>
          </div>

          {audioFile && (
            <div className="audio-preview-box">
              <div className="audio-meta">
                <strong>Ready:</strong> {audioFile.name} ({Math.max(1, Math.round(audioFile.size / 1024))} KB)
              </div>
              {audioPreviewUrl && <audio controls src={audioPreviewUrl} className="audio-player" />}
              {!activeSession?.extractedExpenses?.length && (
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSubmitForAi}
                    disabled={processing || isRecording}
                  >
                    <Sparkles size={15} />
                    {processing ? statusMessage || 'Processing...' : 'Submit for AI Processing'}
                  </button>
                  {activeSession?.status === 'failed' && (
                    <button
                      type="button"
                      className="btn"
                      onClick={handleRetryProcessing}
                      disabled={processing}
                    >
                      <RefreshCw size={15} />
                      Retry AI Processing
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {error && (
        <div className="alert alert-danger">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      {successMessage && (
        <div className="alert alert-success">
          <CheckCircle2 size={15} /> {successMessage}
        </div>
      )}

      {activeSession?.status === 'extracted' && (
        <div className="review-panel">
          <div className="review-header">
            <h3>Review &amp; Confirm Extracted Expenses</h3>
          </div>

          {activeSession.uncertainFlags?.length > 0 && (
            <div className="alert alert-warning">
              Uncertain audio details flagged: {activeSession.uncertainFlags.join('; ')}
            </div>
          )}

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Currency</th>
                  <th>Date</th>
                  <th>Payment</th>
                  <th>Payment Proof *</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {draftExpenses.map((row, index) => (
                  <tr key={index} className={row.uncertain ? 'row-uncertain' : ''}>
                    <td>
                      <input
                        type="text"
                        list="spendflow-categories"
                        value={row.category}
                        onChange={(e) => updateDraftRow(index, 'category', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) => updateDraftRow(index, 'description', e.target.value)}
                      />
                      {row.uncertain && row.uncertaintyReason && (
                        <div className="uncertainty-note">{row.uncertaintyReason}</div>
                      )}
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={row.amount}
                        onChange={(e) => updateDraftRow(index, 'amount', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        maxLength={3}
                        value={row.currency}
                        onChange={(e) => updateDraftRow(index, 'currency', e.target.value.toUpperCase())}
                      />
                    </td>
                    <td>
                      <input
                        type="date"
                        value={row.expenseDate}
                        onChange={(e) => updateDraftRow(index, 'expenseDate', e.target.value)}
                      />
                    </td>
                    <td>
                      <select
                        value={row.paymentType}
                        onChange={(e) => updateDraftRow(index, 'paymentType', e.target.value)}
                      >
                        <option value="Other">Other</option>
                        <option value="UPI / GPay">UPI / GPay</option>
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Card">Card</option>
                      </select>
                    </td>
                    <td className="proof-upload-cell">
                      <input
                        id={`proof-input-${index}`}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = '';
                          handleProofSelection(index, file);
                        }}
                        disabled={confirming}
                      />
                      {row.proofFile ? (
                        <div className="proof-selection">
                          {row.proofPreviewUrl && (
                            <img className="proof-image-preview" src={row.proofPreviewUrl} alt="Payment proof preview" />
                          )}
                          <span className="proof-filename" title={row.proofFile.name}>
                            {row.proofFile.name}
                          </span>
                          {!row.proofPreviewUrl && <span className="muted-text small-text">PDF ready</span>}
                          {row.proofVerifying && (
                            <span className="muted-text small-text">Verifying proof amount...</span>
                          )}
                          {!row.proofVerifying && row.proofVerification?.matches && (
                            <span className="proof-verify-ok">
                              Verified: {formatCurrency(row.proofVerification.detectedAmount, row.proofVerification.currency || row.currency)}
                              {row.proofVerification.paymentApp ? ` (${row.proofVerification.paymentApp})` : ''}
                            </span>
                          )}
                          {!row.proofVerifying && row.proofVerifyError && (
                            <span className="proof-verify-error">{row.proofVerifyError}</span>
                          )}
                          <div className="proof-row-actions">
                            <label className="btn btn-small" htmlFor={`proof-input-${index}`} aria-disabled={confirming}>
                              <Upload size={13} /> Replace
                            </label>
                            <button
                              type="button"
                              className="btn btn-small"
                              onClick={() => removeProof(index)}
                              disabled={confirming}
                            >
                              <X size={13} /> Remove
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="btn btn-small" htmlFor={`proof-input-${index}`} aria-disabled={confirming}>
                          <Upload size={13} /> Upload proof *
                        </label>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-icon-danger"
                        onClick={() => removeDraftRow(index)}
                        title="Remove expense"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <datalist id="spendflow-categories">
            {COMMON_CATEGORIES.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>

          <div className="review-actions">
            <button
              type="button"
              className="btn"
              onClick={addDraftRow}
              disabled={confirming || draftExpenses.length >= MAX_EXPENSE_COUNT}
            >
              <Plus size={15} />
              Add Missing Expense
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleConfirmExpenses}
              disabled={confirming || draftExpenses.length === 0}
            >
              <Send size={15} />
              {confirming ? 'Saving Expenses...' : `Confirm & Submit (${draftExpenses.length})`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
```

### `client/src/context/AuthContext.jsx`

```jsx
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchCurrentUser, getStoredToken, setStoredToken } from '../api/client.js';

const AuthContext = createContext(null);

export function getDashboardPathForRole(role) {
  return role === 'admin' ? '/admin/dashboard' : '/employee/dashboard';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    setLoading(true);
    try {
      const data = await fetchCurrentUser();
      setUser(data.user || null);
      return data.user || null;
    } catch (_err) {
      setStoredToken('');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setSession = useCallback((token, authenticatedUser) => {
    setStoredToken(token);
    setUser(authenticatedUser);
  }, []);

  const logout = useCallback(() => {
    setStoredToken('');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, setSession, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
```

### `client/src/index.css`

```css
:root {
  --bg: #f4f7f9;
  --surface: #ffffff;
  --text: #0f172a;
  --muted: #64748b;
  --border: #e2e8f0;
  --primary: #0f766e;
  --primary-soft: #ccfbf1;
  --success: #15803d;
  --success-soft: #dcfce7;
  --warning: #b45309;
  --warning-soft: #fef3c7;
  --danger: #b91c1c;
  --danger-soft: #fee2e2;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  overflow-x: hidden;
  font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background-color: var(--bg);
  color: var(--text);
  line-height: 1.5;
  -webkit-text-size-adjust: 100%;
}

.app-shell {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.topbar {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 0.9rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.brand-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--primary);
  color: #ffffff;
  display: grid;
  place-items: center;
}

.brand h1 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
}

.brand p {
  margin: 0;
  font-size: 0.8rem;
  color: var(--muted);
}

.phase-badge {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
  font-size: 0.8rem;
  padding: 0.35rem 0.75rem;
  border-radius: 999px;
}

.main-container {
  max-width: 1240px;
  width: 100%;
  margin: 2rem auto;
  padding: 0 1.25rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 1.5rem;
  min-width: 0;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  margin-bottom: 1rem;
}

.card-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 8px;
  padding: 0.5rem 0.9rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}

.btn:hover:not(:disabled) {
  background: #f8fafc;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
}

.status-grid-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.status-tile {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 1rem;
}

.status-label {
  font-size: 0.78rem;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.status-value {
  margin-top: 0.35rem;
  font-size: 1rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.25rem 0.6rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 600;
}

.pill-success {
  background: var(--success-soft);
  color: var(--success);
}

.pill-warning {
  background: var(--warning-soft);
  color: var(--warning);
}

.pill-danger {
  background: var(--danger-soft);
  color: var(--danger);
}

.alert {
  margin-top: 1rem;
  padding: 0.85rem 1rem;
  border-radius: 10px;
  font-size: 0.875rem;
}

.alert-warning {
  background: var(--warning-soft);
  color: var(--warning);
}

.alert-danger {
  background: var(--danger-soft);
  color: var(--danger);
}

.collection-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 0.85rem;
  margin-top: 0.75rem;
}

.collection-item {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 0.9rem;
}

.collection-item h3 {
  margin: 0 0 0.25rem 0;
  font-size: 0.95rem;
}

.collection-item p {
  margin: 0;
  font-size: 0.82rem;
  color: var(--muted);
}

.brand-link {
  text-decoration: none;
  color: inherit;
}

.topnav {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.nav-link {
  text-decoration: none;
  color: var(--muted);
  font-size: 0.875rem;
  font-weight: 500;
  padding: 0.45rem 0.75rem;
  border-radius: 8px;
}

.nav-link:hover {
  background: #f1f5f9;
  color: var(--text);
}

.nav-link.active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.btn-primary {
  background: var(--primary);
  border-color: var(--primary);
  color: #ffffff;
}

.btn-primary:hover:not(:disabled) {
  background: #0d665f;
}

.btn-admin {
  background: #1e293b;
  border-color: #1e293b;
  color: #ffffff;
}

.btn-admin:hover:not(:disabled) {
  background: #0f172a;
}

.btn-block {
  width: 100%;
  justify-content: center;
  padding: 0.65rem 1rem;
}

.pill-primary {
  background: var(--primary-soft);
  color: var(--primary);
}

.pill-department {
  font-size: 1rem;
  padding: 0.4rem 0.95rem;
}

.muted-text {
  color: var(--muted);
  font-size: 0.9rem;
}

.small-text {
  font-size: 0.8rem;
  margin: 0.3rem 0 0;
}

.portal-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
}

.portal-card {
  display: block;
  text-decoration: none;
  color: inherit;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 1.1rem;
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.portal-card:hover {
  border-color: var(--primary);
  transform: translateY(-1px);
}

.portal-card h3 {
  margin: 0.6rem 0 0.25rem;
  font-size: 1rem;
}

.portal-card p {
  margin: 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.portal-card-admin:hover {
  border-color: var(--warning);
}

.auth-wrapper {
  display: flex;
  justify-content: center;
}

.auth-card {
  width: 100%;
  max-width: 460px;
}

.auth-card-admin {
  border-top: 4px solid var(--warning);
}

.auth-header h2 {
  margin: 0.75rem 0 0.25rem;
  font-size: 1.35rem;
}

.auth-header p {
  margin: 0;
}

.auth-form {
  margin-top: 1.25rem;
  display: grid;
  gap: 1rem;
}

.field {
  display: grid;
  gap: 0.35rem;
}

.field label {
  font-size: 0.85rem;
  font-weight: 600;
}

.field input {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.6rem 0.75rem;
  font-size: 0.95rem;
  font-family: inherit;
}

.field input:focus {
  outline: 2px solid var(--primary-soft);
  border-color: var(--primary);
}

.auth-footer {
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 0.85rem;
  color: var(--muted);
}

.auth-footer a {
  color: var(--primary);
  font-weight: 600;
  text-decoration: none;
}

.auth-footer a:hover {
  text-decoration: underline;
}

.table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.data-table th,
.data-table td {
  text-align: left;
  padding: 0.75rem 0.8rem;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.data-table th {
  background: #f8fafc;
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
  white-space: nowrap;
}

.data-table tbody tr:hover {
  background: #f8fafc;
}

.data-table tbody tr:last-child td {
  border-bottom: 0;
}

.data-table input,
.data-table select {
  width: 100%;
  min-width: 90px;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.4rem 0.5rem;
  font-size: 0.84rem;
  font-family: inherit;
}

.field select {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.55rem 0.7rem;
  font-size: 0.9rem;
  font-family: inherit;
  background: #ffffff;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}

.btn-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.btn-danger {
  background: var(--danger);
  border-color: var(--danger);
  color: #ffffff;
}

.btn-danger:hover:not(:disabled) {
  background: #991b1b;
}

.btn-icon-danger {
  color: var(--danger);
  padding: 0.35rem 0.5rem;
}

.link-btn {
  background: none;
  border: none;
  color: var(--primary);
  font-weight: 600;
  font-size: 0.82rem;
  cursor: pointer;
  padding: 0.15rem 0;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  text-decoration: underline;
}

.alert-success {
  background: var(--success-soft);
  color: var(--success);
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.text-success {
  color: var(--success);
}

.text-warning {
  color: var(--warning);
}

.text-danger {
  color: var(--danger);
}

.voice-controls-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1.25rem;
  align-items: center;
}

.voice-mic-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
  overflow: hidden;
}

.voice-wave-backdrop {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  pointer-events: none;
  padding-bottom: 1.25rem;
}

.wave-bar {
  width: 12px;
  border-radius: 999px;
  background: #dcfce7;
  transition: transform 0.25s ease, background-color 0.25s ease;
}

.wave-bar-1 { height: 34px; }
.wave-bar-2 { height: 54px; }
.wave-bar-3 { height: 42px; }
.wave-bar-4 { height: 64px; }
.wave-bar-5 { height: 46px; }
.wave-bar-6 { height: 58px; }
.wave-bar-7 { height: 36px; }

.voice-mic-stage:hover .wave-bar {
  background: #bbf7d0;
}

.voice-mic-stage.is-recording .wave-bar {
  background: #fecaca;
  animation: wavePulse 0.9s ease-in-out infinite alternate;
}

.voice-mic-stage.is-recording .wave-bar-2 { animation-delay: 0.12s; }
.voice-mic-stage.is-recording .wave-bar-3 { animation-delay: 0.24s; }
.voice-mic-stage.is-recording .wave-bar-4 { animation-delay: 0.36s; }
.voice-mic-stage.is-recording .wave-bar-5 { animation-delay: 0.18s; }
.voice-mic-stage.is-recording .wave-bar-6 { animation-delay: 0.3s; }
.voice-mic-stage.is-recording .wave-bar-7 { animation-delay: 0.08s; }

.voice-mic-circle {
  position: relative;
  z-index: 1;
  width: 74px;
  height: 74px;
  border: 0;
  border-radius: 50%;
  background: linear-gradient(145deg, #34b249 0%, #22943a 100%);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 10px 22px rgba(34, 148, 58, 0.28);
  transition: transform 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

.voice-mic-circle:hover:not(:disabled) {
  transform: scale(1.06);
  box-shadow: 0 14px 28px rgba(34, 148, 58, 0.36);
}

.voice-mic-circle:active:not(:disabled) {
  transform: scale(0.97);
}

.voice-mic-circle:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.voice-mic-circle.is-recording {
  background: linear-gradient(145deg, #ef4444 0%, #b91c1c 100%);
  box-shadow: 0 0 0 8px rgba(239, 68, 68, 0.16), 0 10px 24px rgba(185, 28, 28, 0.32);
  animation: micRingPulse 1.4s ease-in-out infinite;
}

.voice-mic-badge {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #ffffff;
  color: #475569;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.2);
}

.voice-mic-hint {
  position: relative;
  z-index: 1;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--muted);
}

.voice-mic-stage.is-recording .voice-mic-hint {
  color: var(--danger);
}

@keyframes wavePulse {
  from { transform: scaleY(0.75); }
  to { transform: scaleY(1.25); }
}

@keyframes micRingPulse {
  0%, 100% {
    box-shadow: 0 0 0 6px rgba(239, 68, 68, 0.18), 0 10px 24px rgba(185, 28, 28, 0.32);
  }
  50% {
    box-shadow: 0 0 0 12px rgba(239, 68, 68, 0.08), 0 12px 28px rgba(185, 28, 28, 0.38);
  }
}

.audio-preview-box {
  margin-top: 1rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #f8fafc;
  display: grid;
  gap: 0.75rem;
}

.audio-player {
  width: 100%;
}

.review-panel {
  margin-top: 1.25rem;
  padding-top: 1.25rem;
  border-top: 2px solid var(--border);
  display: grid;
  gap: 1rem;
}

.review-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.review-header h3 {
  margin: 0;
}

.review-total-badge {
  background: var(--primary-soft);
  color: var(--primary);
  padding: 0.5rem 0.9rem;
  border-radius: 10px;
  font-size: 0.95rem;
}

.transcript-box {
  background: #f8fafc;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 0.85rem 1rem;
}

.transcript-box p {
  margin: 0.35rem 0 0;
  font-size: 0.92rem;
}

.row-uncertain {
  background: #fffbeb;
}

.uncertainty-note {
  margin-top: 0.25rem;
  font-size: 0.78rem;
  color: var(--warning);
}

.rejection-note {
  margin-top: 0.2rem;
  font-size: 0.78rem;
  color: var(--danger);
}

.review-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.btn-small {
  padding: 0.35rem 0.5rem;
  font-size: 0.78rem;
}

.proof-upload-cell {
  min-width: 190px;
}

.proof-selection {
  display: grid;
  gap: 0.4rem;
  min-width: 150px;
}

.proof-image-preview {
  width: 84px;
  height: 64px;
  object-fit: cover;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #ffffff;
}

.proof-filename {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.78rem;
}

.proof-row-actions,
.proof-admin-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-wrap: nowrap;
  white-space: nowrap;
}

.proof-history-status {
  margin-bottom: 0.35rem;
}

.proof-verify-ok {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--success);
}

.proof-verify-error {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--danger);
}

.proof-preview-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgb(15 23 42 / 65%);
}

.proof-preview-modal {
  width: min(900px, 100%);
  max-height: 90vh;
  max-height: 90dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 0.75rem;
  padding: 1rem;
  border-radius: 12px;
  background: #ffffff;
  box-shadow: 0 20px 60px rgb(15 23 42 / 30%);
}

.proof-preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
}

.proof-preview-header > div:first-child {
  min-width: 0;
  word-break: break-word;
}

.proof-preview-header h3 {
  margin: 0 0 0.2rem;
}

.proof-preview-large {
  width: 100%;
  max-height: 75vh;
  object-fit: contain;
  background: #f8fafc;
}

.proof-preview-pdf {
  width: 100%;
  min-height: 70vh;
  border: 1px solid var(--border);
}

.filter-bar {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.85rem;
  margin-bottom: 1rem;
  align-items: end;
}

.session-detail-box,
.rejection-modal-box {
  margin-top: 1rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #f8fafc;
  display: grid;
  gap: 0.75rem;
}

.project-budget-table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.project-budget-table {
  width: 100%;
  min-width: 960px;
  border-collapse: collapse;
  font-size: 0.84rem;
}

.project-budget-table th,
.project-budget-table td {
  padding: 0.75rem 0.7rem;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.project-budget-table th {
  background: #f8fafc;
  color: var(--muted);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
}

.table-sort-button {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  text-align: inherit;
  cursor: pointer;
}

.table-sort-button:hover,
.table-sort-button:focus-visible {
  color: var(--primary);
}

.table-sort-button:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 3px;
  border-radius: 2px;
}

.table-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  margin-top: 0.85rem;
  color: var(--muted);
  font-size: 0.85rem;
}

.table-page-size {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.table-page-size select {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.35rem 0.5rem;
  background: #ffffff;
  color: var(--text);
  font: inherit;
}

.table-page-buttons {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.table-page-buttons .btn {
  align-items: center;
}

.project-budget-table tbody tr:hover {
  background: #f8fafc;
}

.project-budget-table tbody tr:last-child td {
  border-bottom: 0;
}

.project-budget-table .financial-cell {
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.project-name-cell strong,
.project-name-cell span {
  display: block;
}

.project-name-cell span {
  color: var(--muted);
  font-size: 0.76rem;
  margin-top: 0.15rem;
}

.pending-budget-cell {
  color: var(--warning);
  font-weight: 600;
}

.remaining-positive {
  color: var(--success);
}

.remaining-negative {
  color: var(--danger);
}

.over-budget-badge {
  display: block;
  color: var(--danger);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.035em;
}

.project-status-badge {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 600;
  padding: 0.25rem 0.6rem;
  white-space: nowrap;
}

.project-status-badge.is-active {
  background: var(--success-soft);
  color: var(--success);
}

.project-status-badge.is-inactive {
  background: #f1f5f9;
  color: var(--muted);
}

.project-budget-empty {
  color: var(--muted);
  text-align: center;
}

.admin-forms-grid {
  margin-top: 1.25rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1rem;
}

.card > .admin-forms-grid:first-child {
  margin-top: 0;
}

.subpanel-form {
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 1rem;
  display: grid;
  gap: 0.75rem;
  align-content: start;
}

.subpanel-form h3 {
  margin: 0;
  font-size: 0.95rem;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.subpanel-form .alert {
  margin-top: 0;
}

.checkbox-list {
  display: grid;
  gap: 0.35rem;
  max-height: 150px;
  overflow-y: auto;
}

.checkbox-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.85rem;
}

.audit-list {
  margin: 0;
  padding-left: 1.25rem;
  font-size: 0.86rem;
  display: grid;
  gap: 0.35rem;
}

@media (max-width: 960px) {
  .status-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .topbar {
    flex-direction: column;
    align-items: stretch;
    padding: 0.85rem 1rem;
    gap: 0.75rem;
  }

  .topnav {
    width: 100%;
    justify-content: space-between;
  }

  .topnav .nav-link,
  .topnav .btn {
    flex: 1 1 auto;
    justify-content: center;
    text-align: center;
    min-height: 40px;
  }

  .main-container {
    margin: 0.9rem auto;
    padding: 0 0.75rem;
    gap: 0.9rem;
  }

  .card {
    padding: 1rem;
    border-radius: 12px;
  }

  .card-header {
    align-items: flex-start;
  }

  .card-title {
    font-size: 1rem;
  }

  .btn {
    min-height: 40px;
    padding: 0.5rem 0.8rem;
  }

  .btn-small {
    min-height: 34px;
    padding: 0.35rem 0.65rem;
  }

  .field input,
  .field select {
    font-size: 16px;
    min-height: 42px;
  }

  .status-grid,
  .status-grid-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.7rem;
  }

  .status-tile {
    padding: 0.85rem;
  }

  .status-value {
    font-size: 0.95rem;
    word-break: break-word;
  }

  .voice-controls-grid,
  .admin-forms-grid,
  .collection-list,
  .portal-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .filter-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.7rem;
  }

  .review-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .review-actions .btn {
    width: 100%;
    justify-content: center;
  }

  .data-table th,
  .data-table td,
  .project-budget-table th,
  .project-budget-table td {
    padding: 0.65rem 0.6rem;
    font-size: 0.82rem;
  }

  .proof-preview-overlay {
    padding: 0.5rem;
  }

  .proof-preview-modal {
    max-height: 94dvh;
    padding: 0.85rem;
  }

  .proof-preview-pdf {
    min-height: 55dvh;
  }
}

@media (max-width: 400px) {
  .status-grid,
  .status-grid-2,
  .filter-bar {
    grid-template-columns: minmax(0, 1fr);
  }
}
```

### `client/src/main.jsx`

```jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
```

### `client/src/pages/AdminDashboardPage.jsx`

```jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  Check,
  Eye,
  FileSpreadsheet,
  FolderKanban,
  History,
  Plus,
  Receipt,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import {
  approveAdminExpense,
  assignEmployeesToProject,
  bulkReviewAdminExpenses,
  createAdminProject,
  fetchAdminAudioSessionDetail,
  fetchAdminDashboard,
  fetchAdminExpenses,
  fetchExpensePaymentProof,
  fetchExpenseDetail,
  rejectAdminExpense
} from '../api/client.js';
import {
  exportExpensesToExcel,
  exportProjectBudgetsToExcel,
  getUniqueEmployeeNames
} from '../utils/excelExport.js';
import { SortableTableHeader, TablePagination } from '../components/TableControls.jsx';
import { sortRows } from '../utils/table.js';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatMonthYear,
  getMonthYearKey
} from '../utils/format.js';

export function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [filteredExpenses, setFilteredExpenses] = useState([]);
  const [filters, setFilters] = useState({
    status: 'all',
    projectId: 'all',
    employeeId: 'all',
    month: 'all'
  });
  const [projectSort, setProjectSort] = useState({ key: '', direction: 'asc' });
  const [expenseSort, setExpenseSort] = useState({ key: '', direction: 'asc' });
  const [projectPage, setProjectPage] = useState(1);
  const [expensePage, setExpensePage] = useState(1);
  const [projectPageSize, setProjectPageSize] = useState(10);
  const [expensePageSize, setExpensePageSize] = useState(10);

  const [selectedIds, setSelectedIds] = useState([]);
  const [rejectTarget, setRejectTarget] = useState(null); // { mode: 'single'|'bulk', expenseId? }
  const [rejectionReason, setRejectionReason] = useState('');
  const [selectedAudioDetail, setSelectedAudioDetail] = useState(null);
  const [auditExpense, setAuditExpense] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);

  const [newProject, setNewProject] = useState({ name: '', code: '', budget: '', description: '' });
  const [assignState, setAssignState] = useState({ projectId: '', employeeIds: [] });

  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [exportTarget, setExportTarget] = useState('');
  const [proofDownloadingId, setProofDownloadingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [projectError, setProjectError] = useState('');
  const [projectNotice, setProjectNotice] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assignNotice, setAssignNotice] = useState('');

  useEffect(() => {
    return () => {
      if (proofPreview?.url) URL.revokeObjectURL(proofPreview.url);
    };
  }, [proofPreview]);

  const loadAll = useCallback(async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const [dashData, expData] = await Promise.all([
        fetchAdminDashboard(),
        fetchAdminExpenses(activeFilters)
      ]);
      setDashboard(dashData);
      setFilteredExpenses(expData.expenses || []);
    } catch (err) {
      setError(err.message || 'Failed to load admin dashboard');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadAll(filters);
  }, [loadAll, filters]);

  useEffect(() => {
    setProjectPage(1);
    setExpensePage(1);
  }, [filters]);

  const summary = dashboard?.summary || {
    employeesCount: 0,
    projectsCount: 0,
    expensesCount: 0,
    pendingCount: 0,
    pendingAmount: 0
  };
  const projects = dashboard?.projects || [];
  const employees = dashboard?.employees || [];
  const allExpenses = dashboard?.expenses || [];

  const visibleProjects = useMemo(() => {
    const sorted = sortRows(projects, projectSort, (project, key) => {
      const client =
        project.clientName ||
        (typeof project.client === 'string' ? project.client : project.client?.name) ||
        project.code ||
        '—';
      const values = {
        name: project.name || '',
        client,
        budget: Number(project.budget) || 0,
        approvedSpent: Number(project.approvedSpent) || 0,
        pendingReserved: Number(project.pendingReserved) || 0,
        rejectedAmount: Number(project.rejectedAmount) || 0,
        remainingBudget: (Number(project.budget) || 0) - (Number(project.approvedSpent) || 0),
        employees: getUniqueEmployeeNames(project.assignedEmployees).join(', '),
        status: project.status || ''
      };
      return values[key];
    });
    return sorted.slice((projectPage - 1) * projectPageSize, projectPage * projectPageSize);
  }, [projects, projectSort, projectPage, projectPageSize]);

  const visibleExpenses = useMemo(() => {
    const sorted = sortRows(filteredExpenses, expenseSort, (expense, key) => {
      const date = expense.expenseDate || expense.createdAt;
      const values = {
        employee: expense.employeeId?.name || '',
        project: expense.projectId?.name || '',
        month: date ? new Date(date).getTime() : null,
        category: expense.category || '',
        description: expense.description || expense.name || '',
        amount: Number(expense.amount) || 0,
        status: expense.status || ''
      };
      return values[key];
    });
    return sorted.slice((expensePage - 1) * expensePageSize, expensePage * expensePageSize);
  }, [filteredExpenses, expenseSort, expensePage, expensePageSize]);

  useEffect(() => {
    setProjectPage((current) =>
      Math.min(current, Math.max(1, Math.ceil(projects.length / projectPageSize)))
    );
    setExpensePage((current) =>
      Math.min(current, Math.max(1, Math.ceil(filteredExpenses.length / expensePageSize)))
    );
  }, [projects.length, filteredExpenses.length, projectPageSize, expensePageSize]);

  const pendingExpenses = useMemo(
    () => allExpenses.filter((e) => e.status === 'pending'),
    [allExpenses]
  );

  const monthYearOptions = useMemo(() => {
    const map = new Map();
    allExpenses.forEach((expense) => {
      const dateValue = expense.expenseDate || expense.createdAt;
      const key = getMonthYearKey(dateValue);
      if (key && !map.has(key)) {
        map.set(key, formatMonthYear(dateValue));
      }
    });
    return [...map.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([value, label]) => ({ value, label }));
  }, [allExpenses]);

  function handleSort(setSort, setPage, key) {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc'
    }));
    setPage(1);
  }

  function toggleSelectExpense(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAllPending() {
    if (selectedIds.length === pendingExpenses.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingExpenses.map((e) => e._id));
    }
  }

  async function handleApproveSingle(expenseId) {
    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      await approveAdminExpense(expenseId, 'Approved by admin');
      setSelectedIds((prev) => prev.filter((id) => id !== expenseId));
      setNotice('Expense approved and project budget updated.');
      await loadAll(filters);
      if (selectedAudioDetail?.session?._id) {
        const refreshed = await fetchAdminAudioSessionDetail(selectedAudioDetail.session._id);
        setSelectedAudioDetail(refreshed);
      }
    } catch (err) {
      setError(err.message || 'Approval failed');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleBulkApprove(ids = selectedIds) {
    if (!ids.length) return;
    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await bulkReviewAdminExpenses({
        expenseIds: ids,
        decision: 'approve',
        note: 'Bulk approved by admin'
      });
      setSelectedIds([]);
      setNotice(`Approved ${res.updatedCount} expense(s) and updated project budgets.`);
      await loadAll(filters);
      if (selectedAudioDetail?.session?._id) {
        const refreshed = await fetchAdminAudioSessionDetail(selectedAudioDetail.session._id);
        setSelectedAudioDetail(refreshed);
      }
    } catch (err) {
      setError(err.message || 'Bulk approval failed');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSubmitRejection(event) {
    event.preventDefault();
    if (!rejectionReason.trim()) {
      setError('Please enter a rejection reason.');
      return;
    }

    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      if (rejectTarget?.mode === 'single') {
        await rejectAdminExpense(rejectTarget.expenseId, rejectionReason.trim());
        setSelectedIds((prev) => prev.filter((id) => id !== rejectTarget.expenseId));
        setNotice('Expense rejected with audit reason recorded.');
      } else if (rejectTarget?.mode === 'bulk') {
        const res = await bulkReviewAdminExpenses({
          expenseIds: rejectTarget.expenseIds,
          decision: 'reject',
          rejectionReason: rejectionReason.trim()
        });
        setSelectedIds([]);
        setNotice(`Rejected ${res.updatedCount} expense(s) with audit reasons recorded.`);
      }
      setRejectTarget(null);
      setRejectionReason('');
      await loadAll(filters);
      if (selectedAudioDetail?.session?._id) {
        const refreshed = await fetchAdminAudioSessionDetail(selectedAudioDetail.session._id);
        setSelectedAudioDetail(refreshed);
      }
    } catch (err) {
      setError(err.message || 'Rejection failed');
    } finally {
      setActionBusy(false);
    }
  }

  async function openAudioSession(sessionId) {
    setError('');
    try {
      const data = await fetchAdminAudioSessionDetail(sessionId);
      setSelectedAudioDetail(data);
    } catch (err) {
      setError(err.message || 'Could not load audio session details');
    }
  }

  async function openAuditHistory(expenseId) {
    setError('');
    try {
      const data = await fetchExpenseDetail(expenseId);
      setAuditExpense(data.expense);
    } catch (err) {
      setError(err.message || 'Could not load audit history');
    }
  }

  async function openPaymentProof(expense) {
    setError('');
    setProofDownloadingId(expense._id);
    try {
      const proof = await fetchExpensePaymentProof(expense._id);
      const url = URL.createObjectURL(proof.blob);
      const filename = proof.filename || expense.proofOriginalName || 'payment-proof';
      const mimeType = proof.mimeType || expense.proofMimeType || '';
      const isImage =
        mimeType.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|bmp)$/i.test(filename);
      setProofPreview({
        expenseId: expense._id,
        url,
        filename,
        mimeType,
        isImage,
        description: expense.description || expense.name || 'Payment proof'
      });
    } catch (err) {
      setError(err.message || 'Could not open payment proof');
    } finally {
      setProofDownloadingId('');
    }
  }

  async function handleExportProjectsExcel() {
    if (!projects.length) return;
    setError('');
    setExportTarget('projects');
    try {
      await exportProjectBudgetsToExcel(projects);
      setNotice('Exported project budgets & employee assignments to Excel.');
    } catch (err) {
      setError(err.message || 'Failed to export project budgets');
    } finally {
      setExportTarget('');
    }
  }

  async function handleExportExpensesExcel() {
    if (!filteredExpenses.length) return;
    setError('');
    setExportTarget('expenses');
    try {
      await exportExpensesToExcel(filteredExpenses);
      setNotice('Exported filtered expense records to Excel.');
    } catch (err) {
      setError(err.message || 'Failed to export expense records');
    } finally {
      setExportTarget('');
    }
  }

  function renderProofCell(expense, { showRemovedNote = false } = {}) {
    if (expense.proofFilename) {
      return (
        <div className="proof-admin-actions">
          <button
            type="button"
            className="btn btn-small"
            title="View uploaded payment proof"
            aria-label="View uploaded payment proof"
            disabled={proofDownloadingId === expense._id}
            onClick={() => openPaymentProof(expense)}
          >
            <Eye size={14} />
            {proofDownloadingId === expense._id ? 'Loading...' : 'View'}
          </button>
        </div>
      );
    }

    if (showRemovedNote && expense.proofRemovedAt) {
      return <span className="muted-text">Proof removed after approval</span>;
    }

    return <span className="muted-text">Proof not uploaded</span>;
  }

  async function handleCreateProject(event) {
    event.preventDefault();
    setProjectError('');
    setProjectNotice('');
    setActionBusy(true);
    try {
      await createAdminProject({
        name: newProject.name,
        code: newProject.code,
        budget: Number(newProject.budget),
        description: newProject.description
      });
      setNewProject({ name: '', code: '', budget: '', description: '' });
      setProjectNotice('Project created.');
      await loadAll(filters);
    } catch (err) {
      setProjectError(err.message || 'Failed to create project');
    } finally {
      setActionBusy(false);
    }
  }

  function handleSelectProjectForAssign(projectId) {
    setAssignError('');
    setAssignNotice('');
    const project = projects.find((p) => String(p._id) === String(projectId));
    const currentEmpIds = (project?.assignedEmployees || []).map((e) => String(e._id || e));
    setAssignState({ projectId, employeeIds: currentEmpIds });
  }

  function toggleAssignEmployee(empId) {
    setAssignError('');
    setAssignNotice('');
    setAssignState((prev) => ({
      ...prev,
      employeeIds: prev.employeeIds.includes(empId)
        ? prev.employeeIds.filter((id) => id !== empId)
        : [...prev.employeeIds, empId]
    }));
  }

  async function handleSaveAssignments(event) {
    event.preventDefault();
    if (!assignState.projectId) return;
    setActionBusy(true);
    setAssignError('');
    setAssignNotice('');
    try {
      await assignEmployeesToProject(assignState.projectId, assignState.employeeIds);
      setAssignState({ projectId: '', employeeIds: [] });
      setAssignNotice('Project employee assignments updated.');
      await loadAll(filters);
    } catch (err) {
      setAssignError(err.message || 'Failed to update assignments');
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <>
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldCheck size={18} />
            Admin Approval &amp; Budget Dashboard
          </h2>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        <div className="status-grid">
          <div className="status-tile">
            <div className="status-label">Pending Approvals</div>
            <div className="status-value text-warning">
              {summary.pendingCount} ({formatCurrency(summary.pendingAmount)})
            </div>
          </div>
          <div className="status-tile">
            <div className="status-label">Employees</div>
            <div className="status-value">
              <Users size={16} />
              {summary.employeesCount}
            </div>
          </div>
          <div className="status-tile">
            <div className="status-label">Projects</div>
            <div className="status-value">
              <FolderKanban size={16} />
              {summary.projectsCount}
            </div>
          </div>
          <div className="status-tile">
            <div className="status-label">Total Expense Records</div>
            <div className="status-value">
              <Receipt size={16} />
              {summary.expensesCount}
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Receipt size={18} />
            Pending Expense Approvals ({pendingExpenses.length})
          </h2>
          {pendingExpenses.length > 0 && (
            <div className="btn-row">
              <button type="button" className="btn" onClick={toggleSelectAllPending}>
                {selectedIds.length === pendingExpenses.length ? 'Clear Selection' : 'Select All Pending'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedIds.length === 0 || actionBusy}
                onClick={() => handleBulkApprove(selectedIds)}
              >
                <Check size={15} />
                Approve Selected ({selectedIds.length})
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={selectedIds.length === 0 || actionBusy}
                onClick={() => {
                  setRejectTarget({ mode: 'bulk', expenseIds: selectedIds });
                  setRejectionReason('');
                }}
              >
                <X size={15} />
                Reject Selected ({selectedIds.length})
              </button>
            </div>
          )}
        </div>

        {pendingExpenses.length === 0 ? (
          <p className="muted-text">No pending expenses awaiting approval.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Employee</th>
                  <th>Project</th>
                  <th>Category / Description</th>
                  <th>Amount</th>
                  <th>Expense Date</th>
                  <th>Payment Method</th>
                  <th>Payment Proof</th>
                  <th>Submitted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingExpenses.map((expense) => (
                  <tr key={expense._id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(expense._id)}
                        onChange={() => toggleSelectExpense(expense._id)}
                      />
                    </td>
                    <td>{expense.employeeId?.name || expense.employeeId?.email || '—'}</td>
                    <td>{expense.projectId?.name || '—'}</td>
                    <td>
                      <span className="pill pill-primary">{expense.category}</span>
                      <div>{expense.description || expense.name}</div>
                    </td>
                    <td>
                      <strong>{formatCurrency(expense.amount, expense.currency)}</strong>
                    </td>
                    <td>{formatDate(expense.expenseDate)}</td>
                    <td>{expense.paymentType || 'Other'}</td>
                    <td>{renderProofCell(expense)}</td>
                    <td>{formatDateTime(expense.createdAt)}</td>
                    <td>
                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={actionBusy}
                          onClick={() => handleApproveSingle(expense._id)}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={actionBusy}
                          onClick={() => {
                            setRejectTarget({ mode: 'single', expenseId: expense._id });
                            setRejectionReason('');
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rejectTarget && (
          <form className="rejection-modal-box" onSubmit={handleSubmitRejection}>
            <h3>
              {rejectTarget.mode === 'bulk'
                ? `Reject ${rejectTarget.expenseIds.length} Selected Expense(s)`
                : 'Reject Expense'}
            </h3>
            <div className="field">
              <label htmlFor="admin-rejection-reason">Mandatory Rejection Reason</label>
              <input
                id="admin-rejection-reason"
                type="text"
                required
                placeholder="e.g., Personal lunch is outside project travel policy"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
              />
            </div>
            <div className="btn-row">
              <button type="submit" className="btn btn-danger" disabled={actionBusy}>
                Confirm Rejection
              </button>
              <button type="button" className="btn" onClick={() => setRejectTarget(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="card">
        <div className="admin-forms-grid">
          <form className="subpanel-form" onSubmit={handleCreateProject}>
            <h3>
              <Plus size={15} /> Create Project
            </h3>
            <div className="field">
              <label htmlFor="proj-name">Project Name</label>
              <input
                id="proj-name"
                type="text"
                required
                placeholder="Client A Website Development"
                value={newProject.name}
                onChange={(e) => {
                  setProjectError('');
                  setProjectNotice('');
                  setNewProject((p) => ({ ...p, name: e.target.value }));
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="proj-code">Project Code</label>
              <input
                id="proj-code"
                type="text"
                required
                placeholder="CLIENT-A"
                value={newProject.code}
                onChange={(e) => {
                  setProjectError('');
                  setProjectNotice('');
                  setNewProject((p) => ({ ...p, code: e.target.value }));
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="proj-budget">Budget (INR)</label>
              <input
                id="proj-budget"
                type="number"
                min="0"
                required
                placeholder="100000"
                value={newProject.budget}
                onChange={(e) => {
                  setProjectError('');
                  setProjectNotice('');
                  setNewProject((p) => ({ ...p, budget: e.target.value }));
                }}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={actionBusy}>
              Create Project
            </button>
            {projectError && <div className="alert alert-danger">{projectError}</div>}
            {projectNotice && <div className="alert alert-success">{projectNotice}</div>}
          </form>

          <form className="subpanel-form" onSubmit={handleSaveAssignments}>
            <h3>
              <Users size={15} /> Assign Employees to Project
            </h3>
            <div className="field">
              <label htmlFor="assign-project-select">Project</label>
              <select
                id="assign-project-select"
                value={assignState.projectId}
                onChange={(e) => handleSelectProjectForAssign(e.target.value)}
              >
                <option value="">Select a project...</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </div>
            {assignState.projectId && (
              <div className="checkbox-list">
                {employees.length === 0 ? (
                  <p className="muted-text small-text">No registered employees yet.</p>
                ) : (
                  employees.map((emp) => (
                    <label key={emp._id || emp.id} className="checkbox-item">
                      <input
                        type="checkbox"
                        checked={assignState.employeeIds.includes(String(emp._id || emp.id))}
                        onChange={() => toggleAssignEmployee(String(emp._id || emp.id))}
                      />
                      <span>
                        {emp.name} ({emp.email})
                      </span>
                    </label>
                  ))
                )}
              </div>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!assignState.projectId || actionBusy}
            >
              Save Assignments
            </button>
            {assignError && <div className="alert alert-danger">{assignError}</div>}
            {assignNotice && <div className="alert alert-success">{assignNotice}</div>}
          </form>
        </div>
      </section>

      {selectedAudioDetail && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <AudioLines size={18} />
              Audio Submission {selectedAudioDetail.session?.sessionCode}
            </h2>
            <div className="btn-row">
              {(selectedAudioDetail.expenses || []).some((e) => e.status === 'pending') && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={actionBusy}
                    onClick={() =>
                      handleBulkApprove(
                        selectedAudioDetail.expenses
                          .filter((e) => e.status === 'pending')
                          .map((e) => e._id)
                      )
                    }
                  >
                    Approve All Pending in Session
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={actionBusy}
                    onClick={() => {
                      setRejectTarget({
                        mode: 'bulk',
                        expenseIds: selectedAudioDetail.expenses
                          .filter((e) => e.status === 'pending')
                          .map((e) => e._id)
                      });
                      setRejectionReason('');
                    }}
                  >
                    Reject All Pending in Session
                  </button>
                </>
              )}
              <button type="button" className="btn" onClick={() => setSelectedAudioDetail(null)}>
                Close
              </button>
            </div>
          </div>

          <p className="muted-text">
            <strong>Employee:</strong> {selectedAudioDetail.session?.employeeId?.name} (
            {selectedAudioDetail.session?.employeeId?.email}) • <strong>Project:</strong>{' '}
            {selectedAudioDetail.session?.projectId?.name} • <strong>Audio Cleanup:</strong>{' '}
            {selectedAudioDetail.session?.audioDeleted ? 'Deleted after confirmation' : 'Retained'}
          </p>
          <div className="transcript-box">
            <span className="status-label">Transcript</span>
            <p>{selectedAudioDetail.session?.transcript || '—'}</p>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(selectedAudioDetail.expenses || []).map((exp) => (
                  <tr key={exp._id}>
                    <td>{exp.category}</td>
                    <td>
                      {exp.description}
                      {exp.rejectionReason && (
                        <div className="rejection-note">Reason: {exp.rejectionReason}</div>
                      )}
                    </td>
                    <td>{formatCurrency(exp.amount, exp.currency)}</td>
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
                        {exp.status}
                      </span>
                    </td>
                    <td>
                      {exp.status === 'pending' ? (
                        <div className="btn-row">
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={actionBusy}
                            onClick={() => handleApproveSingle(exp._id)}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={actionBusy}
                            onClick={() => {
                              setRejectTarget({ mode: 'single', expenseId: exp._id });
                              setRejectionReason('');
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn" onClick={() => openAuditHistory(exp._id)}>
                          <History size={14} /> Audit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <FolderKanban size={18} />
            Project Budgets &amp; Employee Assignments ({projects.length})
          </h2>
          <button
            type="button"
            className="btn"
            onClick={handleExportProjectsExcel}
            disabled={projects.length === 0 || exportTarget === 'projects'}
          >
            <FileSpreadsheet size={15} />
            {exportTarget === 'projects' ? 'Exporting...' : 'Export Excel'}
          </button>
        </div>

        <div className="project-budget-table-wrap">
          <table className="project-budget-table">
            <thead>
              <tr>
                <th scope="col">S. No.</th>
                <SortableTableHeader
                  label="Project Name"
                  sortKey="name"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                />
                <SortableTableHeader
                  label="Client"
                  sortKey="client"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                />
                <SortableTableHeader
                  label="Total Budget"
                  sortKey="budget"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                  className="financial-cell"
                />
                <SortableTableHeader
                  label="Approved Spent"
                  sortKey="approvedSpent"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                  className="financial-cell"
                />
                <SortableTableHeader
                  label="Pending Reserved"
                  sortKey="pendingReserved"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                  className="financial-cell"
                />
                <SortableTableHeader
                  label="Rejected"
                  sortKey="rejectedAmount"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                  className="financial-cell"
                />
                <SortableTableHeader
                  label="Remaining Budget"
                  sortKey="remainingBudget"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                  className="financial-cell"
                />
                <SortableTableHeader
                  label="Assigned Employees"
                  sortKey="employees"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                />
                <SortableTableHeader
                  label="Status"
                  sortKey="status"
                  sort={projectSort}
                  onSort={(key) => handleSort(setProjectSort, setProjectPage, key)}
                />
              </tr>
            </thead>
            <tbody>
              {projects.length === 0 ? (
                <tr>
                  <td colSpan={10} className="project-budget-empty">No projects yet.</td>
                </tr>
              ) : (
                visibleProjects.map((project, index) => {
                  const totalBudget = Number(project.budget) || 0;
                  const approvedSpent = Number(project.approvedSpent) || 0;
                  const pendingReserved = Number(project.pendingReserved) || 0;
                  const rejectedAmount = Number(project.rejectedAmount) || 0;
                  const remainingBudget = Math.round((totalBudget - approvedSpent) * 100) / 100;
                  const assignedEmployeeNames = getUniqueEmployeeNames(project.assignedEmployees);
                  const isActive = project.status === 'active';
                  const client =
                    project.clientName ||
                    (typeof project.client === 'string' ? project.client : project.client?.name) ||
                    project.code ||
                    '—';

                  return (
                    <tr key={project._id}>
                      <td>{(projectPage - 1) * projectPageSize + index + 1}</td>
                      <td className="project-name-cell">
                        <strong>{project.name}</strong>
                        <span>{project.code}</span>
                      </td>
                      <td>{client}</td>
                      <td className="financial-cell">{formatCurrency(totalBudget)}</td>
                      <td className="financial-cell">{formatCurrency(approvedSpent)}</td>
                      <td className="financial-cell pending-budget-cell">
                        {formatCurrency(pendingReserved)}
                      </td>
                      <td className="financial-cell">{formatCurrency(rejectedAmount)}</td>
                      <td className="financial-cell">
                        <strong className={
                          remainingBudget > 0
                            ? 'remaining-positive'
                            : remainingBudget < 0
                              ? 'remaining-negative'
                              : ''
                        }>
                          {formatCurrency(remainingBudget)}
                        </strong>
                        {remainingBudget < 0 && (
                          <span className="over-budget-badge">OVER BUDGET</span>
                        )}
                      </td>
                      <td>
                        {assignedEmployeeNames.length
                          ? assignedEmployeeNames.join(', ')
                          : 'None'}
                      </td>
                      <td>
                        <span className={`project-status-badge ${isActive ? 'is-active' : 'is-inactive'}`}>
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {projects.length > 0 && (
          <TablePagination
            page={projectPage}
            setPage={setProjectPage}
            pageSize={projectPageSize}
            setPageSize={setProjectPageSize}
            totalItems={projects.length}
          />
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <History size={18} />
            All Expenses &amp; Approval History ({filteredExpenses.length})
          </h2>
          <button
            type="button"
            className="btn"
            onClick={handleExportExpensesExcel}
            disabled={filteredExpenses.length === 0 || exportTarget === 'expenses'}
          >
            <FileSpreadsheet size={15} />
            {exportTarget === 'expenses' ? 'Exporting...' : 'Export Excel'}
          </button>
        </div>

        <div className="filter-bar">
          <div className="field">
            <label htmlFor="adm-filter-status">Status</label>
            <select
              id="adm-filter-status"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="adm-filter-project">Project</label>
            <select
              id="adm-filter-project"
              value={filters.projectId}
              onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="adm-filter-employee">Employee</label>
            <select
              id="adm-filter-employee"
              value={filters.employeeId}
              onChange={(e) => setFilters((f) => ({ ...f, employeeId: e.target.value }))}
            >
              <option value="all">All Employees</option>
              {employees.map((emp) => (
                <option key={emp._id || emp.id} value={emp._id || emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="adm-filter-month">Month &amp; Year</label>
            <select
              id="adm-filter-month"
              value={filters.month}
              onChange={(e) => setFilters((f) => ({ ...f, month: e.target.value }))}
            >
              <option value="all">All Months</option>
              {monthYearOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">S. No.</th>
                <SortableTableHeader
                  label="Employee"
                  sortKey="employee"
                  sort={expenseSort}
                  onSort={(key) => handleSort(setExpenseSort, setExpensePage, key)}
                />
                <SortableTableHeader
                  label="Project"
                  sortKey="project"
                  sort={expenseSort}
                  onSort={(key) => handleSort(setExpenseSort, setExpensePage, key)}
                />
                <SortableTableHeader
                  label="Month & Year"
                  sortKey="month"
                  sort={expenseSort}
                  onSort={(key) => handleSort(setExpenseSort, setExpensePage, key)}
                />
                <SortableTableHeader
                  label="Category"
                  sortKey="category"
                  sort={expenseSort}
                  onSort={(key) => handleSort(setExpenseSort, setExpensePage, key)}
                />
                <SortableTableHeader
                  label="Description"
                  sortKey="description"
                  sort={expenseSort}
                  onSort={(key) => handleSort(setExpenseSort, setExpensePage, key)}
                />
                <SortableTableHeader
                  label="Amount"
                  sortKey="amount"
                  sort={expenseSort}
                  onSort={(key) => handleSort(setExpenseSort, setExpensePage, key)}
                />
                <SortableTableHeader
                  label="Status"
                  sortKey="status"
                  sort={expenseSort}
                  onSort={(key) => handleSort(setExpenseSort, setExpensePage, key)}
                />
              </tr>
            </thead>
            <tbody>
              {visibleExpenses.map((expense, index) => (
                <tr key={expense._id}>
                  <td>{(expensePage - 1) * expensePageSize + index + 1}</td>
                  <td>{expense.employeeId?.name || '—'}</td>
                  <td>{expense.projectId?.name || '—'}</td>
                  <td>{formatMonthYear(expense.expenseDate || expense.createdAt)}</td>
                  <td>{expense.category}</td>
                  <td>
                    <div>{expense.description || expense.name}</div>
                    {expense.rejectionReason && (
                      <div className="rejection-note">Reason: {expense.rejectionReason}</div>
                    )}
                  </td>
                  <td>{formatCurrency(expense.amount, expense.currency)}</td>
                  <td>
                    <span
                      className={`pill ${
                        expense.status === 'approved'
                          ? 'pill-success'
                          : expense.status === 'rejected'
                            ? 'pill-danger'
                            : 'pill-warning'
                      }`}
                    >
                      {expense.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredExpenses.length > 0 && (
          <TablePagination
            page={expensePage}
            setPage={setExpensePage}
            pageSize={expensePageSize}
            setPageSize={setExpensePageSize}
            totalItems={filteredExpenses.length}
          />
        )}

        {auditExpense && (
          <div className="session-detail-box">
            <div className="card-header">
              <h3>
                Audit History — {auditExpense.category}: {auditExpense.description}
              </h3>
              <button type="button" className="btn" onClick={() => setAuditExpense(null)}>
                Close
              </button>
            </div>
            <ul className="audit-list">
              {(auditExpense.auditHistory || []).map((entry, idx) => (
                <li key={idx}>
                  <strong>{entry.action.toUpperCase()}</strong> by{' '}
                  {entry.actorId?.name || entry.actorRole} ({formatDateTime(entry.timestamp)})
                  {entry.note ? ` — ${entry.note}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {proofPreview && (
        <div
          className="proof-preview-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setProofPreview(null);
            }
          }}
        >
          <section className="proof-preview-modal" role="dialog" aria-modal="true" aria-label="Payment proof">
            <header className="proof-preview-header">
              <div>
                <h3>{proofPreview.description}</h3>
                <span className="muted-text">{proofPreview.filename}</span>
              </div>
              <div className="btn-row">
                {proofPreview.mimeType === 'application/pdf' && (
                  <a
                    className="btn btn-small"
                    href={proofPreview.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open PDF
                  </a>
                )}
                <button type="button" className="btn" onClick={() => setProofPreview(null)}>
                  <X size={15} /> Close
                </button>
              </div>
            </header>
            {proofPreview.isImage ? (
              <img className="proof-preview-large" src={proofPreview.url} alt="Uploaded payment proof" />
            ) : (
              <iframe
                className="proof-preview-pdf"
                title="Payment proof PDF preview"
                src={proofPreview.url}
              />
            )}
          </section>
        </div>
      )}
    </>
  );
}
```

### `client/src/pages/AdminLoginPage.jsx`

```jsx
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { formatAuthError, loginAdmin } from '../api/client.js';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { user, setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await loginAdmin({ email, password });
      setSession(data.token, data.user);
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(formatAuthError(err, 'Admin login failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-wrapper">
      <div className="card auth-card auth-card-admin">
        <div className="auth-header">
          <span className="pill pill-warning">
            <ShieldCheck size={14} /> Restricted Admin Access
          </span>
          <h2>Admin Sign In</h2>
          <p className="muted-text">
            Sign in with a provisioned administrator account to inspect company-wide employee and project expenses.
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="admin-login-email">Admin Email</label>
            <input
              id="admin-login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="admin@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="admin-login-password">Password</label>
            <input
              id="admin-login-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <button type="submit" className="btn btn-admin btn-block" disabled={submitting}>
            <ShieldCheck size={16} />
            {submitting ? 'Authenticating...' : 'Sign In as Admin'}
          </button>
        </form>

        <div className="auth-footer">
          <span>
            Employee account? <Link to="/employee/login">Employee Sign In</Link>
          </span>
          <span>
            Need an employee account? <Link to="/employee/register">Register</Link>
          </span>
        </div>
      </div>
    </section>
  );
}
```

### `client/src/pages/EmployeeDashboardPage.jsx`

```jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Filter, FolderKanban, Receipt, User } from 'lucide-react';
import {
  fetchAssignedProjects,
  fetchEmployeeExpenses
} from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { VoiceExpenseSection } from '../components/VoiceExpenseSection.jsx';
import { SortableTableHeader, TablePagination } from '../components/TableControls.jsx';
import { formatCurrency, formatDate } from '../utils/format.js';
import { sortRows } from '../utils/table.js';

export function EmployeeDashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [expenses, setExpenses] = useState([]);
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
    submissionSource: 'all',
    startDate: '',
    endDate: ''
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const [projRes, expRes] = await Promise.all([
        fetchAssignedProjects(),
        fetchEmployeeExpenses(activeFilters)
      ]);
      setProjects(projRes.projects || []);
      setExpenses(expRes.expenses || []);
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

  function handleSort(key) {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc'
    }));
    setPage(1);
  }

  return (
    <>
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <User size={18} />
            Employee Dashboard — {user?.name}
          </h2>
          <div className="btn-row">
            <span className="pill pill-primary pill-department">{user?.department || 'General'}</span>
          </div>
        </div>

        <div className="status-grid status-grid-2">
          <div className="status-tile">
            <div className="status-label">Pending Approval</div>
            <div className="status-value text-warning">{formatCurrency(summary.pendingAmount)}</div>
          </div>
          <div className="status-tile">
            <div className="status-label">Rejected Amount</div>
            <div className="status-value text-danger">{formatCurrency(summary.rejectedAmount)}</div>
          </div>
        </div>
      </section>

      {projects.length > 0 && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <FolderKanban size={18} />
              Assigned Projects ({projects.length})
            </h2>
          </div>
          <div className="collection-list">
            {projects.map((p) => (
              <div key={p._id} className="collection-item">
                <h3>
                  {p.name} ({p.code})
                </h3>
                <p>
                  Budget: {formatCurrency(p.budget)} • Remaining: {formatCurrency(p.remainingBudget)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <VoiceExpenseSection projects={projects} onConfirmed={() => loadDashboard(filters)} />

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Receipt size={18} />
            My Expense Records ({expenses.length})
          </h2>
        </div>

        <div className="filter-bar">
          <div className="field">
            <label htmlFor="emp-filter-project">
              <Filter size={12} /> Project
            </label>
            <select
              id="emp-filter-project"
              value={filters.projectId}
              onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}
            >
              <option value="all">All Assigned Projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="emp-filter-status">Status</label>
            <select
              id="emp-filter-status"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="emp-filter-source">Source</label>
            <select
              id="emp-filter-source"
              value={filters.submissionSource}
              onChange={(e) => setFilters((f) => ({ ...f, submissionSource: e.target.value }))}
            >
              <option value="all">All Sources</option>
              <option value="voice">Voice</option>
              <option value="manual">Manual</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="emp-filter-category">Category</label>
            <input
              id="emp-filter-category"
              type="text"
              list="emp-cat-list"
              placeholder="All categories"
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
            />
            <datalist id="emp-cat-list">
              {categories.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div className="field">
            <label htmlFor="emp-filter-start">From Date</label>
            <input
              id="emp-filter-start"
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="emp-filter-end">To Date</label>
            <input
              id="emp-filter-end"
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
            />
          </div>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}

        {!loading && expenses.length === 0 ? (
          <p className="muted-text">No expense records match the selected filters.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">S. No.</th>
                  <SortableTableHeader label="Date" sortKey="date" sort={sort} onSort={handleSort} />
                  <SortableTableHeader label="Project" sortKey="project" sort={sort} onSort={handleSort} />
                  <SortableTableHeader label="Category" sortKey="category" sort={sort} onSort={handleSort} />
                  <SortableTableHeader label="Description" sortKey="description" sort={sort} onSort={handleSort} />
                  <SortableTableHeader label="Amount" sortKey="amount" sort={sort} onSort={handleSort} />
                  <SortableTableHeader label="Payment Proof" sortKey="proof" sort={sort} onSort={handleSort} />
                  <SortableTableHeader label="Status" sortKey="status" sort={sort} onSort={handleSort} />
                </tr>
              </thead>
              <tbody>
                {visibleExpenses.map((expense, index) => (
                  <tr key={expense._id}>
                    <td>{(page - 1) * pageSize + index + 1}</td>
                    <td>{formatDate(expense.expenseDate)}</td>
                    <td>{expense.projectId?.name || '—'}</td>
                    <td>{expense.category}</td>
                    <td>
                      <div>{expense.description || expense.name}</div>
                      {expense.status === 'rejected' && expense.rejectionReason && (
                        <div className="rejection-note">Reason: {expense.rejectionReason}</div>
                      )}
                    </td>
                    <td>
                      <strong>{formatCurrency(expense.amount, expense.currency)}</strong>
                    </td>
                    <td>
                      <div className="proof-history-status">
                        <span className="muted-text">
                          {expense.proofRemovedAt
                            ? 'Proof removed after approval'
                            : expense.proofFilename
                              ? expense.proofCleanupPending
                                ? 'Proof uploaded (cleanup pending)'
                                : 'Proof uploaded'
                              : 'Proof not uploaded'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`pill ${
                          expense.status === 'approved'
                            ? 'pill-success'
                            : expense.status === 'rejected'
                              ? 'pill-danger'
                              : 'pill-warning'
                        }`}
                      >
                        {expense.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {expenses.length > 0 && (
          <TablePagination
            page={page}
            setPage={setPage}
            pageSize={pageSize}
            setPageSize={setPageSize}
            totalItems={expenses.length}
          />
        )}
      </section>
    </>
  );
}
```

### `client/src/pages/EmployeeLoginPage.jsx`

```jsx
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LogIn, UserCheck } from 'lucide-react';
import { formatAuthError, loginEmployee } from '../api/client.js';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';

export function EmployeeLoginPage() {
  const navigate = useNavigate();
  const { user, setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await loginEmployee({ email, password });
      setSession(data.token, data.user);
      navigate(getDashboardPathForRole(data.user.role), { replace: true });
    } catch (err) {
      setError(formatAuthError(err, 'Employee login failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-wrapper">
      <div className="card auth-card">
        <div className="auth-header">
          <span className="pill pill-primary">
            <UserCheck size={14} /> Employee Portal
          </span>
          <h2>Employee Sign In</h2>
          <p className="muted-text">Sign in with your SpendFlow employee credentials to view your expenses.</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="employee-login-email">Work Email</label>
            <input
              id="employee-login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="employee@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="employee-login-password">Password</label>
            <input
              id="employee-login-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            <LogIn size={16} />
            {submitting ? 'Signing in...' : 'Sign In as Employee'}
          </button>
        </form>

        <div className="auth-footer">
          <span>
            New employee? <Link to="/employee/register">Create an account</Link>
          </span>
          <span>
            Administrator? <Link to="/admin/login">Admin Sign In</Link>
          </span>
        </div>
      </div>
    </section>
  );
}
```

### `client/src/pages/EmployeeRegisterPage.jsx`

```jsx
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { registerEmployee } from '../api/client.js';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';

export function EmployeeRegisterPage() {
  const navigate = useNavigate();
  const { user, setSession } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await registerEmployee({ name, email, password, department });
      setSession(data.token, data.user);
      navigate('/employee/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-wrapper">
      <div className="card auth-card">
        <div className="auth-header">
          <span className="pill pill-primary">
            <UserPlus size={14} /> Employee Onboarding
          </span>
          <h2>Employee Registration</h2>
          <p className="muted-text">Create your SpendFlow employee account using your name, email, and password.</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="register-name">Full Name</label>
            <input
              id="register-name"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              placeholder="Aarav Sharma"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="register-email">Work Email</label>
            <input
              id="register-email"
              type="email"
              required
              autoComplete="email"
              placeholder="aarav@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="register-department">Department (optional)</label>
            <input
              id="register-department"
              type="text"
              placeholder="Operations"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="register-password">Password</label>
            <input
              id="register-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            <UserPlus size={16} />
            {submitting ? 'Creating account...' : 'Register Employee Account'}
          </button>
        </form>

        <div className="auth-footer">
          <span>
            Already registered? <Link to="/employee/login">Employee Sign In</Link>
          </span>
          <span>
            Administrator? <Link to="/admin/login">Admin Sign In</Link>
          </span>
        </div>
      </div>
    </section>
  );
}
```

### `client/src/utils/excelExport.js`

```javascript
import writeXlsxFile from 'write-excel-file/browser';
import { formatDate, formatDateTime, formatMonthYear } from './format.js';

function getDateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function makeHeader(title) {
  return {
    value: title,
    fontWeight: 'bold',
    backgroundColor: '#f1f5f9'
  };
}

/**
 * Extracts unique display names for assigned employees on a project.
 * @param {Array<object>} assignedEmployees
 * @returns {string[]}
 */
export function getUniqueEmployeeNames(assignedEmployees) {
  if (!Array.isArray(assignedEmployees)) return [];

  const names = new Map();
  assignedEmployees.forEach((employee) => {
    const name =
      employee && typeof employee === 'object'
        ? String(employee.name || employee.email || '').trim()
        : '';
    const normalizedName = name.toLocaleLowerCase();
    if (name && !names.has(normalizedName)) {
      names.set(normalizedName, name);
    }
  });

  return [...names.values()];
}

function getProjectClientName(project) {
  return (
    project.clientName ||
    (typeof project.client === 'string' ? project.client : project.client?.name) ||
    project.code ||
    '—'
  );
}

function getProofExportStatus(expense) {
  if (expense.proofFilename) {
    return expense.proofOriginalName ? `Uploaded (${expense.proofOriginalName})` : 'Uploaded';
  }
  if (expense.proofRemovedAt) {
    return 'Removed after approval';
  }
  return 'Not uploaded';
}

/**
 * Exports Project Budgets & Employee Assignments rows to an .xlsx spreadsheet.
 * @param {Array<object>} projects
 */
export async function exportProjectBudgetsToExcel(projects) {
  const columns = [
    {
      header: makeHeader('Project Name'),
      type: String,
      width: 28,
      value: (p) => String(p.name || '—')
    },
    {
      header: makeHeader('Project Code'),
      type: String,
      width: 16,
      value: (p) => String(p.code || '—')
    },
    {
      header: makeHeader('Client'),
      type: String,
      width: 20,
      value: (p) => String(getProjectClientName(p))
    },
    {
      header: makeHeader('Total Budget'),
      type: Number,
      format: '#,##0.00',
      width: 16,
      value: (p) => Number(p.budget) || 0
    },
    {
      header: makeHeader('Approved Spent'),
      type: Number,
      format: '#,##0.00',
      width: 16,
      value: (p) => Number(p.approvedSpent) || 0
    },
    {
      header: makeHeader('Pending Reserved'),
      type: Number,
      format: '#,##0.00',
      width: 18,
      value: (p) => Number(p.pendingReserved) || 0
    },
    {
      header: makeHeader('Rejected'),
      type: Number,
      format: '#,##0.00',
      width: 14,
      value: (p) => Number(p.rejectedAmount) || 0
    },
    {
      header: makeHeader('Remaining Budget'),
      type: Number,
      format: '#,##0.00',
      width: 18,
      value: (p) => {
        const total = Number(p.budget) || 0;
        const spent = Number(p.approvedSpent) || 0;
        return Math.round((total - spent) * 100) / 100;
      }
    },
    {
      header: makeHeader('Budget Status'),
      type: String,
      width: 16,
      value: (p) => {
        const total = Number(p.budget) || 0;
        const spent = Number(p.approvedSpent) || 0;
        return total - spent < 0 ? 'Over Budget' : 'Within Budget';
      }
    },
    {
      header: makeHeader('Assigned Employees'),
      type: String,
      width: 32,
      value: (p) => {
        const names = getUniqueEmployeeNames(p.assignedEmployees);
        return names.length ? names.join(', ') : 'None';
      }
    },
    {
      header: makeHeader('Status'),
      type: String,
      width: 12,
      value: (p) => (p.status === 'active' ? 'Active' : 'Inactive')
    }
  ];

  await writeXlsxFile(
    projects,
    { sheet: 'Project Budgets', columns },
    { worker: false }
  ).toFile(`spendflow-project-budgets-${getDateStamp()}.xlsx`);
}

/**
 * Exports filtered expense records to an .xlsx spreadsheet.
 * @param {Array<object>} expenses
 */
export async function exportExpensesToExcel(expenses) {
  const columns = [
    {
      header: makeHeader('Employee'),
      type: String,
      width: 20,
      value: (e) => String(e.employeeId?.name || e.employeeId?.email || '—')
    },
    {
      header: makeHeader('Employee Email'),
      type: String,
      width: 26,
      value: (e) => String(e.employeeId?.email || '—')
    },
    {
      header: makeHeader('Project'),
      type: String,
      width: 24,
      value: (e) => String(e.projectId?.name || '—')
    },
    {
      header: makeHeader('Category'),
      type: String,
      width: 18,
      value: (e) => String(e.category || '—')
    },
    {
      header: makeHeader('Description'),
      type: String,
      width: 36,
      value: (e) => String(e.description || e.name || '—')
    },
    {
      header: makeHeader('Amount'),
      type: Number,
      format: '#,##0.00',
      width: 14,
      value: (e) => Number(e.amount) || 0
    },
    {
      header: makeHeader('Currency'),
      type: String,
      width: 10,
      value: (e) => String(e.currency || 'INR')
    },
    {
      header: makeHeader('Expense Date'),
      type: String,
      width: 16,
      value: (e) => String(formatDate(e.expenseDate))
    },
    {
      header: makeHeader('Month & Year'),
      type: String,
      width: 14,
      value: (e) => String(formatMonthYear(e.expenseDate || e.createdAt))
    },
    {
      header: makeHeader('Payment Method'),
      type: String,
      width: 16,
      value: (e) => String(e.paymentType || 'Other')
    },
    {
      header: makeHeader('Source'),
      type: String,
      width: 12,
      value: (e) => String(e.submissionSource || 'manual')
    },
    {
      header: makeHeader('Payment Proof'),
      type: String,
      width: 26,
      value: (e) => getProofExportStatus(e)
    },
    {
      header: makeHeader('Status'),
      type: String,
      width: 12,
      value: (e) => String(e.status || '—')
    },
    {
      header: makeHeader('Rejection Reason'),
      type: String,
      width: 28,
      value: (e) => String(e.rejectionReason || '')
    },
    {
      header: makeHeader('Submitted At'),
      type: String,
      width: 22,
      value: (e) => String(formatDateTime(e.createdAt))
    }
  ];

  await writeXlsxFile(
    expenses,
    { sheet: 'Expenses', columns },
    { worker: false }
  ).toFile(`spendflow-expenses-${getDateStamp()}.xlsx`);
}
```

### `client/src/utils/format.js`

```javascript
export function formatCurrency(amount, currency = 'INR') {
  const num = Number(amount) || 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: 2
    }).format(num);
  } catch (_err) {
    return `${currency || 'INR'} ${num.toFixed(2)}`;
  }
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatMonthYear(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short'
  });
}

export function getMonthYearKey(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function toInputDate(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}
```

### `client/src/utils/table.js`

```javascript
export function sortRows(rows, sort, getValue) {
  if (!sort.key) return rows;

  const direction = sort.direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => {
      const value = getValue(row, sort.key);
      return { row, index, value: Number.isNaN(value) ? null : value };
    })
    .sort((a, b) => {
      if (a.value == null && b.value == null) return a.index - b.index;
      if (a.value == null) return 1;
      if (b.value == null) return -1;

      let comparison;
      if (typeof a.value === 'number' && typeof b.value === 'number') {
        comparison = a.value - b.value;
      } else {
        comparison = String(a.value).localeCompare(String(b.value), undefined, {
          numeric: true,
          sensitivity: 'base'
        });
      }
      return comparison === 0 ? a.index - b.index : comparison * direction;
    })
    .map(({ row }) => row);
}
```

### `client/vite.config.js`

```javascript
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveApiProxyTarget(mode) {
  const clientEnv = loadEnv(mode, __dirname, '');
  if (clientEnv.VITE_API_URL) {
    return clientEnv.VITE_API_URL.replace(/\/$/, '');
  }

  const serverEnvPath = path.resolve(__dirname, '../server/.env');
  if (fs.existsSync(serverEnvPath)) {
    const content = fs.readFileSync(serverEnvPath, 'utf8');
    const portMatch = content.match(/^\s*PORT\s*=\s*(\d+)\s*$/m);
    if (portMatch) {
      return `http://localhost:${portMatch[1]}`;
    }
  }

  return 'http://localhost:5000';
}

export default defineConfig(({ mode }) => {
  const apiTarget = resolveApiProxyTarget(mode);

  return {
    plugins: [react()],
    server: {
      host: true,
      allowedHosts: true,
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          timeout: 180000,
          proxyTimeout: 180000,
          configure: (proxy) => {
            proxy.on('error', (_err, _req, res) => {
              if (res && typeof res.writeHead === 'function' && !res.headersSent) {
                res.writeHead(503, { 'Content-Type': 'application/json' });
                res.end(
                  JSON.stringify({
                    ok: false,
                    errorCode: 'BACKEND_UNAVAILABLE',
                    error: `SpendFlow API server is unreachable at ${apiTarget}. Start or restart the backend and Vite dev servers.`
                  })
                );
              }
            });
          }
        }
      }
    }
  };
});
```

### `package.json`

```json
{
  "name": "spendflow",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "description": "SpendFlow - Simple Voice-Based Company Expense Tracker",
  "workspaces": [
    "client",
    "server"
  ],
  "engines": {
    "node": ">=20"
  },
  "dependencies": {
    "@google/genai": "^2.32.0",
    "@vercel/blob": "^2.9.0",
    "bcryptjs": "^3.0.3",
    "cors": "^2.8.5",
    "dotenv": "^16.4.7",
    "express": "^4.21.2",
    "jsonwebtoken": "^9.0.3",
    "mongoose": "^8.9.5",
    "multer": "^2.5.0"
  },
  "scripts": {
    "build": "npm run build:client",
    "dev:server": "npm --prefix server run dev",
    "dev:client": "npm --prefix client run dev",
    "build:client": "npm --prefix client run build",
    "test:server": "npm --prefix server test",
    "check:db": "npm --prefix server run check:db",
    "seed:admin": "npm --prefix server run seed:admin"
  }
}
```

### `README.md`

```markdown
# SpendFlow – Voice-Based Company Expense Tracker

## Project Structure
- `api/index.js` — Vercel Serverless Function entry point for `/api/*` (reuses the cached MongoDB Atlas connection and Express app; does not call `app.listen()`).
- `client/` — React 18 + Vite 6 + React Router frontend (`client/dist/`).
- `server/` — Node.js + Express + Mongoose backend (`server/src/index.js` for local dev, `server/src/app.js` for Express app factory).
- `vercel.json` — Vercel build, API rewrite (`/api/(.*)` → `/api/index.js`), and SPA fallback (`/(.*)` → `/index.html`).

## Environment Setup
1. Copy `server/.env.example` to `server/.env` and fill in `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY`. The URI database path selects the database (defaults to `spendflow` if omitted).
2. Copy `client/.env.example` to `client/.env` only if you want to override `VITE_API_URL` (leave empty for Vite proxy locally and same-origin `/api` on Vercel).
3. See root `.env.example` for the full list of Vercel production environment variables.

## Temporary Media Retention Policy
- **Audio recordings:** Uploaded temporarily to `server/uploads/temp` (local) or Vercel Blob (`temp-audio/`, when `BLOB_READ_WRITE_TOKEN` is set), sent to Google Gemini for transcription & extraction, and **automatically deleted immediately after extraction succeeds** (`AUDIO_RETENTION_POLICY=delete_after_extract`). Failed transcriptions keep the temporary audio only until retry succeeds.
- **Payment proofs:** Mandatory PDF, JPG/JPEG, PNG, or WEBP proof (amount verified against the expense via Gemini) is stored temporarily in `server/uploads/payment-proofs` (local) or private Vercel Blob (`payment-proofs/`) and served strictly through authenticated employee/admin routes. **When an admin approves the expense, the payment proof file and its storage reference are automatically deleted.**

## Local Commands
- Install all workspace dependencies: `npm install`
- Run backend dev server: `npm run dev:server`
- Run frontend dev server: `npm run dev:client`
- Check MongoDB connection: `npm run check:db`
- Seed/update admin user from `server/.env`: `npm run seed:admin`
- Run server tests: `npm run test:server`
- Build frontend: `npm run build:client`

## Deploying to Vercel
1. Push your repository to GitHub (`.env` and `uploads/` are gitignored).
2. Import the repository in **Vercel** (keep Root Directory as `./` — `vercel.json` builds `client/dist` and routes `/api/*` to `api/index.js`).
3. Create a **Vercel Blob** store in **Vercel → Storage → Create Database → Blob** and link it to the project (sets `BLOB_READ_WRITE_TOKEN` automatically).
4. In **Vercel → Project Settings → Environment Variables**, add:
   - `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`
   - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, `GEMINI_TIMEOUT_MS=60000`
   - `AUDIO_RETENTION_POLICY=delete_after_extract`
   - `BLOB_ACCESS=private` (or `public` if your Blob store is public)
   - `CLIENT_URL` (your `https://<project>.vercel.app` URL)
5. In **MongoDB Atlas → Network Access**, allow Vercel serverless connections, and ensure the admin user has been seeded via `npm run seed:admin`.
6. Deploy and verify `GET https://<your-domain>/api/health`.
```

### `server/.env.example`

```env
PORT=5000
MONGODB_URI=mongodb+srv://<db-user>:<url-encoded-password>@<cluster-host>/<database>?retryWrites=true&w=majority
JWT_SECRET=change_this_to_a_long_random_secret
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_MS=60000
GEMINI_MAX_RETRIES=2
MAX_AUDIO_SIZE_MB=15
AUDIO_RETENTION_POLICY=delete_after_extract
BLOB_READ_WRITE_TOKEN=your_vercel_blob_read_write_token
BLOB_ACCESS=private
CLIENT_URL=http://localhost:5173
ADMIN_NAME=Your Name
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace_with_a_unique_password
ADMIN_DEPARTMENT=Management
```

### `server/package.json`

```json
{
  "name": "spendflow-server",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "node --watch src/index.js",
    "start": "node src/index.js",
    "check:db": "node src/scripts/checkDb.js",
    "seed:admin": "node src/scripts/seedAdmin.js",
    "test": "node --test tests"
  },
  "dependencies": {
    "@google/genai": "^2.32.0",
    "@vercel/blob": "^2.9.0",
    "bcryptjs": "^3.0.3",
    "cors": "^2.8.5",
    "dotenv": "^16.4.7",
    "express": "^4.21.2",
    "jsonwebtoken": "^9.0.3",
    "mongoose": "^8.9.5",
    "multer": "^2.5.0"
  }
}
```

### `server/src/app.js`

```javascript
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { getDbStatus, isMongoConnectionError } from './config/db.js';
import { env, resolveAllowedOrigins } from './config/env.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createRequireDatabase } from './middleware/dbReady.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createExpenseRouter } from './routes/expenseRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createProjectRouter } from './routes/projectRoutes.js';
import { createAudioExpenseRouter } from './routes/audioExpenseRoutes.js';
import { createAudioUploadMiddleware } from './middleware/audioUpload.js';
import { createPaymentProofUploadMiddleware } from './middleware/paymentProofUpload.js';
import { createGeminiExpenseService } from './services/geminiExpenseService.js';

/**
 * Builds and configures the Express application.
 * @param {{
 *   clientUrl?: string,
 *   getDbStatusFn?: () => object,
 *   jwtSecret?: string,
 *   jwtExpiresIn?: string,
 *   geminiApiKey?: string,
 *   geminiModel?: string,
 *   geminiTimeoutMs?: number,
 *   geminiMaxRetries?: number,
 *   geminiService?: object,
 *   maxAudioSizeMb?: number,
 *   audioRetentionPolicy?: string,
 *   uploadDir?: string,
 *   paymentProofUploadDir?: string,
 *   blobClient?: object,
 *   UserModel?: object,
 *   ProjectModel?: object,
 *   ExpenseModel?: object,
 *   AudioSessionModel?: object
 * }} [options]
 */
export function createApp(options = {}) {
  const app = express();
  const allowedOrigins = resolveAllowedOrigins(options.clientUrl || env.clientUrl);
  const getDbStatusFn = options.getDbStatusFn || getDbStatus;
  const jwtSecret = options.jwtSecret !== undefined ? options.jwtSecret : env.jwtSecret;
  const jwtExpiresIn = options.jwtExpiresIn || env.jwtExpiresIn || '7d';
  const geminiApiKey = options.geminiApiKey !== undefined ? options.geminiApiKey : env.geminiApiKey;
  const geminiModel = options.geminiModel || env.geminiModel || 'gemini-2.5-flash';
  const geminiTimeoutMs = options.geminiTimeoutMs || env.geminiTimeoutMs || 60000;
  const geminiMaxRetries =
    options.geminiMaxRetries !== undefined ? options.geminiMaxRetries : env.geminiMaxRetries;
  const maxAudioSizeBytes = (options.maxAudioSizeMb || env.maxAudioSizeMb || 15) * 1024 * 1024;
  const audioRetentionPolicy =
    options.audioRetentionPolicy || env.audioRetentionPolicy || 'delete_after_extract';
  const useMemoryUploads = options.blobClient ? true : undefined;

  const usesInjectedModels = Boolean(
    options.UserModel || options.ProjectModel || options.ExpenseModel || options.AudioSessionModel
  );
  const requireDatabase = createRequireDatabase({
    getConnection: () =>
      options.UserModel?.db ||
      options.ProjectModel?.db ||
      options.ExpenseModel?.db ||
      (usesInjectedModels ? undefined : mongoose.connection),
    getDbStatusFn
  });

  const { requireAuth, requireRole } = createAuthMiddleware({
    jwtSecret,
    UserModel: options.UserModel
  });

  const audioUploadMiddleware = createAudioUploadMiddleware({
    maxFileSizeBytes: maxAudioSizeBytes,
    uploadDir: options.uploadDir,
    useMemoryStorage: useMemoryUploads
  });
  const paymentProofUploadMiddleware = createPaymentProofUploadMiddleware({
    uploadDir: options.paymentProofUploadDir,
    useMemoryStorage: useMemoryUploads
  });

  const geminiService =
    options.geminiService ||
    createGeminiExpenseService({
      apiKey: geminiApiKey,
      model: geminiModel,
      timeoutMs: geminiTimeoutMs,
      maxRetries: geminiMaxRetries
    });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const database = getDbStatusFn();
    const isConnected = Boolean(database?.connected);
    const readiness = isConnected
      ? 'ready'
      : database?.reconnecting
        ? 'reconnecting'
        : 'not_ready';

    res.status(isConnected ? 200 : 503).json({
      ok: isConnected,
      service: 'spendflow-api',
      phase: 1,
      server: {
        status: 'running',
        uptimeSeconds: Math.floor(process.uptime())
      },
      readiness,
      timestamp: new Date().toISOString(),
      database
    });
  });

  app.use(
    '/api/auth',
    createAuthRouter({
      jwtSecret,
      jwtExpiresIn,
      UserModel: options.UserModel,
      requireAuth,
      getDbStatusFn
    })
  );

  app.use(
    '/api/projects',
    requireDatabase,
    createProjectRouter({
      ProjectModel: options.ProjectModel,
      ExpenseModel: options.ExpenseModel,
      requireAuth
    })
  );

  app.use(
    '/api/audio-expenses',
    requireDatabase,
    createAudioExpenseRouter({
      AudioSessionModel: options.AudioSessionModel,
      ExpenseModel: options.ExpenseModel,
      ProjectModel: options.ProjectModel,
      audioUploadMiddleware,
      paymentProofUploadMiddleware,
      audioUploadDir: options.uploadDir,
      paymentProofStorageDir: options.paymentProofUploadDir,
      blobClient: options.blobClient,
      geminiService,
      audioRetentionPolicy,
      requireAuth
    })
  );

  app.use(
    '/api/expenses',
    requireDatabase,
    createExpenseRouter({
      ExpenseModel: options.ExpenseModel,
      paymentProofStorageDir: options.paymentProofUploadDir,
      blobClient: options.blobClient,
      requireAuth
    })
  );

  app.use(
    '/api/admin',
    requireDatabase,
    createAdminRouter({
      UserModel: options.UserModel,
      ProjectModel: options.ProjectModel,
      ExpenseModel: options.ExpenseModel,
      AudioSessionModel: options.AudioSessionModel,
      paymentProofStorageDir: options.paymentProofUploadDir,
      paymentProofCleanupFn: options.paymentProofCleanupFn,
      blobClient: options.blobClient,
      requireAuth,
      requireRole
    })
  );

  app.use((req, res) => {
    res.status(404).json({
      ok: false,
      errorCode: 'ROUTE_NOT_FOUND',
      error: `Route not found: ${req.method} ${req.originalUrl}`
    });
  });

  app.use((err, _req, res, _next) => {
    if (isMongoConnectionError(err)) {
      return res.status(503).json({
        ok: false,
        errorCode: 'DATABASE_UNAVAILABLE',
        error: 'Database is unavailable. Check the MongoDB connection and try again.'
      });
    }

    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      ok: false,
      errorCode: err.errorCode || 'INTERNAL_SERVER_ERROR',
      error: err.message || 'Internal server error'
    });
  });

  return app;
}
```

### `server/src/config/db.js`

```javascript
import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

const INITIAL_BACKOFF_MS = 5000;
const MAX_BACKOFF_MS = 60000;

const globalScope = globalThis;
const managerState =
  globalScope.__spendflowDbManagerState ||
  (globalScope.__spendflowDbManagerState = {
    activeUri: '',
    inFlightConnectPromise: null,
    reconnectTimer: null,
    reconnectAttempts: 0,
    autoReconnect: false,
    isReconnecting: false,
    isShuttingDown: false,
    lastDbError: null,
    lastConnectedAt: null,
    lastDisconnectedAt: null,
    lastErrorAt: null,
    onFailure: null
  });

const registeredConnections =
  globalScope.__spendflowRegisteredConnections ||
  (globalScope.__spendflowRegisteredConnections = new WeakSet());

/**
 * Returns a safe MongoDB error message suitable for logs and health diagnostics.
 * @param {unknown} error
 */
export function sanitizeMongoError(error) {
  const message = error instanceof Error ? error.message : String(error || '');
  return message.replace(
    /(mongodb(?:\+srv)?:\/\/)[^\s/]+@(?=[^/\s]+)/gi,
    '$1[redacted]@'
  );
}

/**
 * Extracts safe per-node details from Mongoose server selection errors.
 * @param {unknown} error
 */
export function getMongoServerErrors(error) {
  const servers = error?.reason?.servers;
  if (!(servers instanceof Map)) {
    return [];
  }

  return [...servers.entries()].flatMap(([host, server]) =>
    server.error
      ? [
          {
            host,
            name: server.error.name || 'MongoNetworkError',
            code: server.error.code || null,
            message: sanitizeMongoError(server.error)
          }
        ]
      : []
  );
}

/**
 * Extracts non-secret diagnostic details from a MongoDB URI without exposing credentials.
 * @param {string} uri
 */
export function getMongoUriDiagnostics(uri) {
  const trimmed = typeof uri === 'string' ? uri.trim() : '';
  if (!trimmed) {
    return {
      exists: false,
      hostname: null,
      username: null,
      hasPlaceholder: false,
      hasUnencodedAt: false,
      hasUnencodedSpecialChars: false
    };
  }

  const hasPlaceholder =
    trimmed.includes('<username>') ||
    trimmed.includes('<password>') ||
    trimmed.includes('<cluster>') ||
    /<[^>\s]+>/.test(trimmed);

  const schemeMatch = trimmed.match(/^mongodb(?:\+srv)?:\/\/(.*)$/);
  if (!schemeMatch) {
    return {
      exists: true,
      hostname: null,
      username: null,
      hasPlaceholder,
      hasUnencodedAt: false,
      hasUnencodedSpecialChars: false
    };
  }

  const rest = schemeMatch[1];
  const boundaryIdx = rest.search(/[/?#]/);
  const authority = boundaryIdx === -1 ? rest : rest.slice(0, boundaryIdx);
  const atMatches = authority.match(/@/g);
  const atCount = atMatches ? atMatches.length : 0;

  if (atCount === 0) {
    return {
      exists: true,
      hostname: authority || null,
      username: null,
      hasPlaceholder,
      hasUnencodedAt: false,
      hasUnencodedSpecialChars: false
    };
  }

  // Use the last '@' so hostname resolves accurately even if credentials contain an unencoded '@'.
  const lastAtIdx = authority.lastIndexOf('@');
  const userinfo = authority.slice(0, lastAtIdx);
  const hostname = authority.slice(lastAtIdx + 1) || null;
  const colonIdx = userinfo.indexOf(':');
  const username = (colonIdx === -1 ? userinfo : userinfo.slice(0, colonIdx)) || null;
  const password = colonIdx === -1 ? '' : userinfo.slice(colonIdx + 1);

  const hasUnencodedAt = atCount > 1;
  const hasUnencodedSpecialChars =
    /[:/?#\[\]\s]/.test(password) || (username ? /[/?#\[\]\s]/.test(username) : false);

  return {
    exists: true,
    hostname,
    username,
    hasPlaceholder,
    hasUnencodedAt,
    hasUnencodedSpecialChars
  };
}

/**
 * Validates that a MongoDB connection string is configured and non-placeholder.
 * @param {string} uri
 */
export function validateMongoUri(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured in server/.env');
  }
  const diagnostics = getMongoUriDiagnostics(uri);
  if (diagnostics.hasPlaceholder) {
    throw new Error('MONGODB_URI still contains placeholder values; replace them with your MongoDB Atlas credentials');
  }
  if (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://');
  }
  if (!diagnostics.hostname) {
    throw new Error('MONGODB_URI is missing a valid cluster hostname');
  }
  if (diagnostics.hasUnencodedAt) {
    throw new Error('MONGODB_URI contains an unencoded "@" in the username or password; percent-encode "@" as "%40"');
  }
  if (diagnostics.hasUnencodedSpecialChars) {
    throw new Error('MONGODB_URI contains unencoded special characters in the username or password; percent-encode reserved characters');
  }
}

/**
 * Uses the database in the URI, defaulting to spendflow when none is specified.
 * @param {string} uri
 */
export function getMongoDatabaseName(uri) {
  const schemeMatch = uri.match(/^mongodb(?:\+srv)?:\/\/(.*)$/);
  if (!schemeMatch) {
    return 'spendflow';
  }

  const rest = schemeMatch[1];
  const boundaryIdx = rest.search(/[/?#]/);
  if (boundaryIdx === -1 || rest[boundaryIdx] !== '/') {
    return 'spendflow';
  }

  const database = rest.slice(boundaryIdx + 1).split(/[?#]/, 1)[0];
  if (!database) {
    return 'spendflow';
  }

  try {
    return decodeURIComponent(database);
  } catch {
    return database;
  }
}

export function isMongoAuthenticationError(error) {
  const messages = [
    error?.message,
    ...getMongoServerErrors(error).map((serverError) => serverError.message)
  ]
    .filter(Boolean)
    .join(' ');
  return error?.code === 18 || /authentication failed|bad auth/i.test(messages);
}

/**
 * Determines whether an error came from MongoDB connectivity/network loss
 * rather than application logic, validation, or bad user credentials.
 * @param {unknown} error
 * @param {{ readyState?: number }} [connection]
 */
export function isMongoConnectionError(error, connection) {
  if (!error) return false;
  const name = String(error?.name || '');
  const message = String(error?.message || '');
  const connectionErrorNames = new Set([
    'MongoNetworkError',
    'MongoNetworkTimeoutError',
    'MongoServerSelectionError',
    'MongooseServerSelectionError',
    'MongoTopologyClosedError',
    'MongoNotConnectedError',
    'MongoWaitQueueTimeoutError',
    'MongoConnectionPoolClearedError'
  ]);

  if (connectionErrorNames.has(name)) {
    return true;
  }

  if (
    /Server selection timed out|Topology is closed|Client must be connected|not connected|ECONNRESET|ETIMEDOUT|ENOTFOUND|ECONNREFUSED/i.test(
      message
    )
  ) {
    return true;
  }

  if (connection && typeof connection.readyState === 'number' && connection.readyState !== 1) {
    return name.startsWith('Mongo');
  }

  return false;
}

function clearReconnectTimer() {
  if (managerState.reconnectTimer) {
    clearTimeout(managerState.reconnectTimer);
    managerState.reconnectTimer = null;
  }
}

export function computeReconnectDelayMs(attempt) {
  return Math.min(INITIAL_BACKOFF_MS * 2 ** Math.min(attempt, 4), MAX_BACKOFF_MS);
}

/**
 * Registers Mongoose lifecycle listeners once per connection instance.
 * @param {typeof mongoose} [mongooseInstance]
 */
export function registerConnectionListeners(mongooseInstance = mongoose) {
  const conn = mongooseInstance?.connection;
  if (!conn || typeof conn.on !== 'function' || registeredConnections.has(conn)) {
    return;
  }
  registeredConnections.add(conn);

  const markConnected = (eventName) => {
    clearReconnectTimer();
    managerState.isReconnecting = false;
    managerState.reconnectAttempts = 0;
    managerState.lastDbError = null;
    managerState.lastConnectedAt = new Date().toISOString();
    console.log(
      `MongoDB ${eventName}: ${conn.host || 'cluster'}/${conn.name || getMongoDatabaseName(managerState.activeUri)}`
    );
  };

  conn.on('connected', () => markConnected('connected'));
  conn.on('reconnected', () => markConnected('reconnected'));

  conn.on('reconnecting', () => {
    managerState.isReconnecting = true;
    console.warn('MongoDB driver is reconnecting...');
  });

  conn.on('error', (err) => {
    managerState.lastDbError = sanitizeMongoError(err);
    managerState.lastErrorAt = new Date().toISOString();
    console.warn(`MongoDB connection error: ${managerState.lastDbError}`);
  });

  conn.on('disconnected', () => {
    managerState.lastDisconnectedAt = new Date().toISOString();
    if (managerState.isShuttingDown || !managerState.autoReconnect || !managerState.activeUri) {
      managerState.isReconnecting = false;
      return;
    }

    console.warn('MongoDB disconnected. Scheduling controlled reconnect.');
    scheduleReconnect(mongooseInstance);
  });
}

function scheduleReconnect(mongooseInstance = mongoose) {
  if (managerState.isShuttingDown || !managerState.activeUri) {
    return;
  }
  if (mongooseInstance?.connection?.readyState === 1) {
    clearReconnectTimer();
    managerState.isReconnecting = false;
    return;
  }
  if (managerState.reconnectTimer || managerState.inFlightConnectPromise) {
    return;
  }

  const delayMs = computeReconnectDelayMs(managerState.reconnectAttempts);
  managerState.isReconnecting = true;

  managerState.reconnectTimer = setTimeout(async () => {
    managerState.reconnectTimer = null;
    if (managerState.isShuttingDown || !managerState.activeUri) {
      managerState.isReconnecting = false;
      return;
    }
    if (mongooseInstance?.connection?.readyState === 1) {
      managerState.isReconnecting = false;
      managerState.reconnectAttempts = 0;
      return;
    }

    managerState.reconnectAttempts += 1;
    try {
      await connectDB(managerState.activeUri, mongooseInstance);
      managerState.isReconnecting = false;
      managerState.reconnectAttempts = 0;
    } catch (err) {
      if (typeof managerState.onFailure === 'function') {
        managerState.onFailure(err, computeReconnectDelayMs(managerState.reconnectAttempts));
      }
      if (isMongoAuthenticationError(err)) {
        managerState.isReconnecting = false;
        console.error(`MongoDB reconnection stopped due to authentication failure: ${sanitizeMongoError(err)}`);
        return;
      }
      scheduleReconnect(mongooseInstance);
    }
  }, delayMs);
}

/**
 * Connects Mongoose to MongoDB Atlas (or a provided URI) while preventing duplicate concurrent connects.
 * @param {string} uri
 * @param {typeof mongoose} [mongooseInstance]
 */
export async function connectDB(uri, mongooseInstance = mongoose) {
  validateMongoUri(uri);
  managerState.activeUri = uri;

  if (mongooseInstance?.connection?.readyState === 1) {
    managerState.lastDbError = null;
    managerState.isReconnecting = false;
    return mongooseInstance;
  }

  if (managerState.inFlightConnectPromise) {
    return managerState.inFlightConnectPromise;
  }

  registerConnectionListeners(mongooseInstance);

  managerState.inFlightConnectPromise = (async () => {
    try {
      const isServerless = process.env.VERCEL === '1';
      const conn = await mongooseInstance.connect(uri, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: isServerless ? 5 : 10,
        minPoolSize: 0,
        maxIdleTimeMS: 60000,
        heartbeatFrequencyMS: 10000,
        family: 4,
        dbName: getMongoDatabaseName(uri)
      });
      managerState.lastDbError = null;
      managerState.isReconnecting = false;
      managerState.reconnectAttempts = 0;
      managerState.lastConnectedAt = new Date().toISOString();
      return conn;
    } catch (err) {
      managerState.lastDbError = sanitizeMongoError(err);
      managerState.lastErrorAt = new Date().toISOString();
      throw err;
    } finally {
      managerState.inFlightConnectPromise = null;
    }
  })();

  return managerState.inFlightConnectPromise;
}

/**
 * Retries transient connection failures with capped exponential backoff.
 * @param {string} uri
 * @param {{ onFailure?: (error: Error, retryDelayMs: number) => void, wait?: (ms: number) => Promise<void>, connect?: (uri: string) => Promise<object> }} [options]
 */
export async function connectDBWithRetry(
  uri,
  { onFailure = () => {}, wait = delay, connect = connectDB } = {}
) {
  validateMongoUri(uri);

  let retryDelayMs = INITIAL_BACKOFF_MS;
  while (true) {
    try {
      return await connect(uri);
    } catch (err) {
      if (isMongoAuthenticationError(err)) {
        throw err;
      }

      onFailure(err, retryDelayMs);
      await wait(retryDelayMs);
      retryDelayMs = Math.min(retryDelayMs * 2, 30000);
    }
  }
}

/**
 * Initializes the singleton database manager before starting the HTTP server.
 * Attempts an initial connection synchronously; if a recoverable network error occurs,
 * schedules background exponential-backoff reconnection so the server stays alive in degraded mode.
 * @param {string} uri
 * @param {{ onFailure?: (error: Error, retryDelayMs: number) => void, mongooseInstance?: typeof mongoose }} [options]
 */
export async function initDatabaseManager(
  uri,
  { onFailure = () => {}, mongooseInstance = mongoose } = {}
) {
  validateMongoUri(uri);
  managerState.isShuttingDown = false;
  managerState.autoReconnect = true;
  managerState.activeUri = uri;
  managerState.onFailure = onFailure;
  registerConnectionListeners(mongooseInstance);

  try {
    const conn = await connectDB(uri, mongooseInstance);
    return { connected: true, conn };
  } catch (err) {
    if (isMongoAuthenticationError(err)) {
      throw err;
    }
    onFailure(err, computeReconnectDelayMs(managerState.reconnectAttempts));
    scheduleReconnect(mongooseInstance);
    return { connected: false, error: err };
  }
}

/**
 * Cleanly stops reconnection timers and closes the shared Mongoose connection on shutdown.
 * @param {typeof mongoose} [mongooseInstance]
 */
export async function shutdownDatabase(mongooseInstance = mongoose) {
  managerState.isShuttingDown = true;
  managerState.autoReconnect = false;
  managerState.isReconnecting = false;
  clearReconnectTimer();
  if (mongooseInstance?.connection && mongooseInstance.connection.readyState !== 0) {
    await mongooseInstance.disconnect();
  }
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Returns the current Mongoose connection status without exposing credentials.
 * @param {typeof mongoose} [mongooseInstance]
 */
export function getDbStatus(mongooseInstance = mongoose) {
  const conn = mongooseInstance?.connection || {};
  const readyState = typeof conn.readyState === 'number' ? conn.readyState : 0;
  const connected = readyState === 1;
  const reconnecting = !connected && (managerState.isReconnecting || readyState === 2);

  return {
    connected,
    reconnecting,
    status: connected ? 'connected' : reconnecting ? 'reconnecting' : 'disconnected',
    state: READY_STATE_LABELS[readyState] || 'unknown',
    dbName: connected ? (conn.name || null) : null,
    host: connected ? (conn.host || null) : null,
    reconnectAttempts: managerState.reconnectAttempts,
    lastConnectedAt: managerState.lastConnectedAt,
    lastDisconnectedAt: managerState.lastDisconnectedAt,
    lastErrorAt: managerState.lastErrorAt,
    error: managerState.lastDbError ? sanitizeMongoError(managerState.lastDbError) : null
  };
}

export function setLastDbError(message) {
  managerState.lastDbError = message ? sanitizeMongoError(message) : null;
  if (managerState.lastDbError) {
    managerState.lastErrorAt = new Date().toISOString();
  }
}

export function resetDatabaseManagerForTests() {
  clearReconnectTimer();
  managerState.activeUri = '';
  managerState.inFlightConnectPromise = null;
  managerState.reconnectAttempts = 0;
  managerState.autoReconnect = false;
  managerState.isReconnecting = false;
  managerState.isShuttingDown = false;
  managerState.lastDbError = null;
  managerState.lastConnectedAt = null;
  managerState.lastDisconnectedAt = null;
  managerState.lastErrorAt = null;
  managerState.onFailure = null;
}
```

### `server/src/config/env.js`

```javascript
import fs from 'node:fs';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const localEnvPath = path.resolve(__dirname, '../../.env');

if (fs.existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath });
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim(),
  jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '7d').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 60000,
  geminiMaxRetries: process.env.GEMINI_MAX_RETRIES !== undefined ? Number(process.env.GEMINI_MAX_RETRIES) : 2,
  maxAudioSizeMb: Number(process.env.MAX_AUDIO_SIZE_MB) || 15,
  audioRetentionPolicy: (process.env.AUDIO_RETENTION_POLICY || 'delete_after_extract').trim(),
  blobReadWriteToken: (process.env.BLOB_READ_WRITE_TOKEN || '').trim(),
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').trim(),
  vercelUrl: (process.env.VERCEL_URL || '').trim(),
  vercelProductionUrl: (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim(),
  isVercel: process.env.VERCEL === '1'
};

/**
 * Resolves allowed CORS origins from CLIENT_URL (supports comma-separated list)
 * and Vercel deployment URLs when hosted on Vercel.
 * @param {string} [clientUrl]
 */
export function resolveAllowedOrigins(clientUrl = env.clientUrl) {
  const origins = new Set();
  const rawList = String(clientUrl || '')
    .split(',')
    .map((item) => item.trim().replace(/\/$/, ''))
    .filter(Boolean);

  for (const origin of rawList) {
    origins.add(origin);
  }

  for (const host of [env.vercelUrl, env.vercelProductionUrl]) {
    if (host) {
      const normalized = host.startsWith('http') ? host : `https://${host}`;
      origins.add(normalized.replace(/\/$/, ''));
    }
  }

  return [...origins];
}

const DEFAULT_JWT_PLACEHOLDER = 'change_this_to_a_long_random_secret';

/**
 * Validates that JWT_SECRET is configured and not using the example placeholder.
 * @param {string} secret
 */
export function validateJwtSecret(secret) {
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  if (secret === DEFAULT_JWT_PLACEHOLDER) {
    throw new Error('JWT_SECRET still contains the default placeholder; set a secure random secret');
  }
  if (secret.length < 16) {
    throw new Error('JWT_SECRET must be at least 16 characters long');
  }
}
```

### `server/src/index.js`

```javascript
import { env } from './config/env.js';
import {
  getDbStatus,
  getMongoServerErrors,
  initDatabaseManager,
  sanitizeMongoError,
  setLastDbError,
  shutdownDatabase
} from './config/db.js';
import { createApp } from './app.js';
import { cleanupAbandonedTempAudio } from './services/audioStorage.js';
import { retryPendingPaymentProofCleanup } from './services/paymentProofCleanup.js';

function startPaymentProofCleanupWorker() {
  const retryCleanup = () => {
    if (!getDbStatus().connected) {
      return;
    }
    retryPendingPaymentProofCleanup().catch((error) => {
      const code = String(error?.code || error?.name || 'UnknownError').replace(/[^a-zA-Z0-9_-]/g, '');
      console.error(`Payment proof cleanup scan failed (${code}).`);
    });
  };
  retryCleanup();
  const timer = setInterval(retryCleanup, 60000);
  timer.unref();
  return timer;
}

function logMongoFailure(err, retryDelayMs) {
  const safeError = sanitizeMongoError(err);
  setLastDbError(safeError);
  console.warn(`MongoDB connection failed: ${safeError}`);
  for (const serverError of getMongoServerErrors(err)) {
    console.warn(
      `MongoDB node connection failed (${serverError.host}, ${serverError.code || serverError.name}): ${serverError.message}`
    );
  }
  console.warn(`Retrying MongoDB connection in ${Math.round(retryDelayMs / 1000)}s.`);
}

async function startServer() {
  cleanupAbandonedTempAudio().catch(() => {});

  try {
    const dbInit = await initDatabaseManager(env.mongodbUri, {
      onFailure: logMongoFailure
    });
    if (dbInit.connected) {
      const status = getDbStatus();
      console.log(`MongoDB ready before server start: ${status.host}/${status.dbName}`);
    } else {
      console.warn('Starting Express server in degraded mode while MongoDB reconnects in the background.');
    }
  } catch (err) {
    console.error(`MongoDB initialization failed permanently: ${sanitizeMongoError(err)}`);
    process.exit(1);
  }

  const app = createApp({ clientUrl: env.clientUrl });
  const server = app.listen(env.port, () => {
    console.log(`SpendFlow API listening on http://localhost:${env.port}`);
  });
  server.requestTimeout = Math.max(180000, env.geminiTimeoutMs * (env.geminiMaxRetries + 1) + 15000);
  server.headersTimeout = 65000;

  const cleanupTimer = startPaymentProofCleanupWorker();

  const shutdown = async (signal) => {
    console.log(`Received ${signal}. Shutting down SpendFlow API...`);
    clearInterval(cleanupTimer);
    await new Promise((resolve) => server.close(resolve));
    await shutdownDatabase().catch(() => {});
    process.exit(0);
  };

  process.once('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

startServer();
```

### `server/src/middleware/audioUpload.js`

```javascript
import multer from 'multer';
import {
  buildSafeAudioFilename,
  ensureTempAudioDir,
  isSupportedAudioFile,
  TEMP_AUDIO_DIR
} from '../services/audioStorage.js';
import { isBlobStorageConfigured } from '../services/blobStorage.js';

/**
 * Builds multer middleware for temporary authenticated audio uploads.
 * Uses memoryStorage when Vercel Blob storage is active (no local persistent disk),
 * and diskStorage for local/test temp directories.
 * @param {{ maxFileSizeBytes?: number, uploadDir?: string, useMemoryStorage?: boolean }} [options]
 */
export function createAudioUploadMiddleware(options = {}) {
  const maxFileSizeBytes = options.maxFileSizeBytes || 15 * 1024 * 1024;
  const uploadDir = options.uploadDir || TEMP_AUDIO_DIR;
  const useMemoryStorage =
    options.useMemoryStorage !== undefined
      ? options.useMemoryStorage
      : !options.uploadDir && isBlobStorageConfigured();

  const storage = useMemoryStorage
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination(_req, _file, cb) {
          try {
            ensureTempAudioDir(uploadDir);
            cb(null, uploadDir);
          } catch (err) {
            cb(err);
          }
        },
        filename(_req, file, cb) {
          cb(null, buildSafeAudioFilename(file.mimetype, file.originalname));
        }
      });

  const upload = multer({
    storage,
    limits: {
      fileSize: maxFileSizeBytes,
      files: 1
    },
    fileFilter(_req, file, cb) {
      if (!isSupportedAudioFile(file.mimetype, file.originalname)) {
        const err = new Error(
          'Unsupported audio format. Please upload MP3, WAV, M4A, WebM, or OGG audio.'
        );
        err.statusCode = 400;
        return cb(err);
      }
      return cb(null, true);
    }
  });

  const singleAudio = upload.single('audio');

  return function handleAudioUpload(req, res, next) {
    singleAudio(req, res, (err) => {
      if (!err) {
        return next();
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          const maxMb = Math.round(maxFileSizeBytes / (1024 * 1024));
          return res.status(413).json({
            ok: false,
            error: `Audio file is too large. Maximum allowed size is ${maxMb} MB.`
          });
        }
        return res.status(400).json({
          ok: false,
          error: `Audio upload error: ${err.message}`
        });
      }
      return res.status(err.statusCode || 400).json({
        ok: false,
        error: err.message || 'Invalid audio upload'
      });
    });
  };
}
```

### `server/src/middleware/auth.js`

```javascript
import { isMongoConnectionError } from '../config/db.js';
import { User } from '../models/User.js';
import { toSafeUser, verifyAuthToken } from '../utils/auth.js';

/**
 * Builds authentication and role-based authorization middleware.
 * @param {{ jwtSecret: string, UserModel?: typeof User }} options
 */
export function createAuthMiddleware({ jwtSecret, UserModel = User }) {
  async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        ok: false,
        errorCode: 'AUTH_REQUIRED',
        error: 'Authentication required'
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        ok: false,
        errorCode: 'AUTH_TOKEN_MISSING',
        error: 'Authentication token is missing'
      });
    }

    let payload;
    try {
      payload = verifyAuthToken(token, jwtSecret);
      if (!payload?.sub) {
        return res.status(401).json({
          ok: false,
          errorCode: 'AUTH_TOKEN_INVALID',
          error: 'Invalid authentication token'
        });
      }
    } catch (_err) {
      return res.status(401).json({
        ok: false,
        errorCode: 'AUTH_TOKEN_INVALID',
        error: 'Invalid or expired authentication token'
      });
    }

    if (UserModel.db && UserModel.db.readyState !== 1) {
      return res.status(503).json({
        ok: false,
        errorCode: UserModel.db.readyState === 2 ? 'DATABASE_RECONNECTING' : 'DATABASE_UNAVAILABLE',
        error: 'Database is unavailable. Check the MongoDB connection and try again.'
      });
    }

    try {
      const user = await UserModel.findById(payload.sub);
      if (!user) {
        return res.status(401).json({
          ok: false,
          errorCode: 'AUTH_USER_NOT_FOUND',
          error: 'Authenticated user no longer exists'
        });
      }

      if (user.isActive === false) {
        return res.status(403).json({
          ok: false,
          errorCode: 'ACCOUNT_DEACTIVATED',
          error: 'Account is deactivated'
        });
      }

      req.user = toSafeUser(user);
      return next();
    } catch (err) {
      if (isMongoConnectionError(err, UserModel.db)) {
        return res.status(503).json({
          ok: false,
          errorCode: 'DATABASE_UNAVAILABLE',
          error: 'Database is unavailable. Check the MongoDB connection and try again.'
        });
      }
      return next(err);
    }
  }

  function requireRole(...allowedRoles) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({
          ok: false,
          errorCode: 'AUTH_REQUIRED',
          error: 'Authentication required'
        });
      }
      if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
          ok: false,
          errorCode: 'FORBIDDEN_ROLE',
          error: 'Forbidden: insufficient permissions'
        });
      }
      return next();
    };
  }

  return { requireAuth, requireRole };
}
```

### `server/src/middleware/dbReady.js`

```javascript
import { getDbStatus } from '../config/db.js';

/**
 * Waits briefly when a Mongoose connection is actively connecting/reconnecting.
 * @param {import('mongoose').Connection | { readyState?: number, once?: Function, removeListener?: Function }} connection
 * @param {number} [timeoutMs]
 */
export function waitForDatabase(connection, timeoutMs = 10000) {
  if (!connection || typeof connection.once !== 'function' || typeof connection.removeListener !== 'function') {
    return Promise.resolve(connection?.readyState === 1);
  }

  return new Promise((resolve) => {
    let timeout;
    const finish = () => {
      if (timeout) {
        clearTimeout(timeout);
      }
      connection.removeListener('connected', finish);
      connection.removeListener('reconnected', finish);
      connection.removeListener('disconnected', finish);
      connection.removeListener('error', finish);
      resolve(connection.readyState === 1);
    };

    connection.once('connected', finish);
    connection.once('reconnected', finish);
    connection.once('disconnected', finish);
    connection.once('error', finish);
    timeout = setTimeout(finish, timeoutMs);
    if (connection.readyState !== 2) {
      finish();
    }
  });
}

/**
 * Express middleware that ensures MongoDB is connected before executing database queries.
 * When injected test models omit `.db`, requests proceed so in-memory unit mocks still work.
 * @param {{ getConnection?: () => object | undefined, getDbStatusFn?: () => object, waitTimeoutMs?: number }} [options]
 */
export function createRequireDatabase({
  getConnection = () => undefined,
  getDbStatusFn = getDbStatus,
  waitTimeoutMs = 10000
} = {}) {
  return async function requireDatabase(_req, res, next) {
    const connection = getConnection();
    if (!connection) {
      return next();
    }

    if (connection.readyState === 2) {
      await waitForDatabase(connection, waitTimeoutMs);
    }

    if (connection.readyState !== 1) {
      const dbStatus = typeof getDbStatusFn === 'function' ? getDbStatusFn() : {};
      const isReconnecting = Boolean(dbStatus?.reconnecting || connection.readyState === 2);
      return res.status(503).json({
        ok: false,
        errorCode: isReconnecting ? 'DATABASE_RECONNECTING' : 'DATABASE_UNAVAILABLE',
        error: 'Database is unavailable. Check the MongoDB connection and try again.'
      });
    }

    return next();
  };
}
```

### `server/src/middleware/paymentProofUpload.js`

```javascript
import multer from 'multer';
import { isBlobStorageConfigured } from '../services/blobStorage.js';
import {
  buildPaymentProofFilename,
  ensurePaymentProofDir,
  getPaymentProofExtension,
  PAYMENT_PROOF_DIR
} from '../services/paymentProofStorage.js';

const DEFAULT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_PROOF_FILES_PER_CONFIRMATION = 20;

/**
 * Builds authenticated payment-proof upload middleware.
 * Uses memoryStorage when Vercel Blob storage is active (serverless),
 * and diskStorage when writing to a local directory.
 * @param {{ maxFileSizeBytes?: number, uploadDir?: string, useMemoryStorage?: boolean }} [options]
 */
export function createPaymentProofUploadMiddleware(options = {}) {
  const maxFileSizeBytes = options.maxFileSizeBytes || DEFAULT_MAX_FILE_SIZE_BYTES;
  const uploadDir = options.uploadDir || PAYMENT_PROOF_DIR;
  const useMemoryStorage =
    options.useMemoryStorage !== undefined
      ? options.useMemoryStorage
      : !options.uploadDir && isBlobStorageConfigured();

  const storage = useMemoryStorage
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination(_req, _file, callback) {
          try {
            ensurePaymentProofDir(uploadDir);
            callback(null, uploadDir);
          } catch (error) {
            callback(error);
          }
        },
        filename(_req, file, callback) {
          try {
            callback(null, buildPaymentProofFilename(file.mimetype, file.originalname));
          } catch (error) {
            callback(error);
          }
        }
      });

  const upload = multer({
    storage,
    limits: {
      fileSize: maxFileSizeBytes,
      files: MAX_PROOF_FILES_PER_CONFIRMATION
    },
    fileFilter(_req, file, callback) {
      if (!/^proof_\d+$/.test(file.fieldname)) {
        const error = new Error('Payment proofs must be attached to an expense row.');
        error.statusCode = 400;
        return callback(error);
      }
      if (!getPaymentProofExtension(file.mimetype, file.originalname)) {
        const error = new Error('Upload a PDF, JPG, JPEG, PNG, or WEBP payment proof.');
        error.statusCode = 400;
        return callback(error);
      }
      return callback(null, true);
    }
  });

  const proofFiles = upload.any();
  return function handlePaymentProofUpload(req, res, next) {
    proofFiles(req, res, (error) => {
      if (!error) {
        return next();
      }
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          ok: false,
          error: `Payment proof is too large. Maximum allowed size is ${Math.round(maxFileSizeBytes / (1024 * 1024))} MB.`
        });
      }
      if (error instanceof multer.MulterError) {
        return res.status(400).json({
          ok: false,
          error: `Payment proof upload error: ${error.message}`
        });
      }
      return res.status(error.statusCode || 400).json({
        ok: false,
        error: error.message || 'Invalid payment proof upload'
      });
    });
  };
}
```

### `server/src/models/AudioSession.js`

```javascript
import mongoose from 'mongoose';

const extractedExpenseDraftSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      trim: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true
    },
    description: {
      type: String,
      required: true,
      trim: true
    },
    expenseDate: {
      type: Date,
      required: true
    },
    uncertain: {
      type: Boolean,
      default: false
    },
    uncertaintyReason: {
      type: String,
      default: '',
      trim: true
    }
  },
  { _id: false }
);

const audioSessionSchema = new mongoose.Schema(
  {
    sessionCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    idempotencyKey: {
      type: String,
      default: null,
      trim: true
    },
    confirmIdempotencyKey: {
      type: String,
      default: null,
      trim: true
    },
    originalFilename: {
      type: String,
      default: '',
      trim: true
    },
    mimeType: {
      type: String,
      required: true,
      trim: true
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 1
    },
    tempFilePath: {
      type: String,
      default: ''
    },
    audioDeleted: {
      type: Boolean,
      default: false
    },
    audioDeletedAt: {
      type: Date,
      default: null
    },
    audioDeletionError: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: ['uploaded', 'processing', 'extracted', 'confirming', 'confirmed', 'failed'],
      default: 'uploaded',
      index: true
    },
    transcript: {
      type: String,
      default: ''
    },
    detectedLanguages: {
      type: [String],
      default: []
    },
    extractedExpenses: {
      type: [extractedExpenseDraftSchema],
      default: []
    },
    extractedTotalAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    uncertainFlags: {
      type: [String],
      default: []
    },
    confirmedExpenseIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Expense'
      }
    ],
    errorMessage: {
      type: String,
      default: ''
    },
    uploadedAt: {
      type: Date,
      default: Date.now
    },
    processedAt: {
      type: Date,
      default: null
    },
    confirmedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.tempFilePath;
        delete ret.__v;
        return ret;
      }
    }
  }
);

audioSessionSchema.index(
  { employeeId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export const AudioSession =
  mongoose.models.AudioSession || mongoose.model('AudioSession', audioSessionSchema);
```

### `server/src/models/Expense.js`

```javascript
import mongoose from 'mongoose';

const auditEntrySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['created', 'updated', 'approved', 'rejected', 'deleted'],
      required: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    actorRole: {
      type: String,
      enum: ['employee', 'admin'],
      required: true
    },
    note: {
      type: String,
      default: ''
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    paymentType: {
      type: String,
      enum: ['UPI / GPay', 'Cash', 'Bank Transfer', 'Card', 'Other'],
      default: 'Other',
      required: true
    },
    category: {
      type: String,
      required: true,
      trim: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true
    },
    expenseDate: {
      type: Date,
      required: true,
      index: true
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    submissionSource: {
      type: String,
      enum: ['voice', 'manual'],
      default: 'voice',
      index: true
    },
    proofUrl: {
      type: String,
      default: ''
    },
    proofMimeType: {
      type: String,
      default: ''
    },
    proofFilename: {
      type: String,
      default: ''
    },
    proofOriginalName: {
      type: String,
      default: ''
    },
    proofSize: {
      type: Number,
      default: 0
    },
    proofUploadedAt: {
      type: Date,
      default: null
    },
    proofRemovedAt: {
      type: Date,
      default: null
    },
    proofCleanupPending: {
      type: Boolean,
      default: false
    },
    proofCleanupAttempts: {
      type: Number,
      default: 0,
      min: 0
    },
    missingProofReason: {
      type: String,
      default: '',
      trim: true
    },
    flaggedForReview: {
      type: Boolean,
      default: false
    },
    uncertaintyReason: {
      type: String,
      default: '',
      trim: true
    },
    audioSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AudioSession',
      default: null,
      index: true
    },
    voiceBatchId: {
      type: String,
      default: null,
      index: true
    },
    transcript: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    },
    auditHistory: {
      type: [auditEntrySchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

export const Expense = mongoose.models.Expense || mongoose.model('Expense', expenseSchema);
```

### `server/src/models/Project.js`

```javascript
import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    budget: {
      type: Number,
      required: true,
      min: 0
    },
    approvedSpent: {
      type: Number,
      default: 0,
      min: 0
    },
    pendingReserved: {
      type: Number,
      default: 0,
      min: 0
    },
    rejectedAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    remainingBudget: {
      type: Number,
      default: null
    },
    availableBudgetAfterPending: {
      type: Number,
      default: null
    },
    assignedEmployees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        index: true
      }
    ],
    status: {
      type: String,
      enum: ['active', 'completed', 'archived'],
      default: 'active'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

export const Project = mongoose.models.Project || mongoose.model('Project', projectSchema);
```

### `server/src/models/User.js`

```javascript
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true
    },
    role: {
      type: String,
      enum: ['employee', 'admin'],
      default: 'employee',
      required: true
    },
    department: {
      type: String,
      required: true,
      default: 'General',
      trim: true
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
```

### `server/src/routes/adminRoutes.js`

```javascript
import express from 'express';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Expense } from '../models/Expense.js';
import { AudioSession } from '../models/AudioSession.js';
import { toSafeUser } from '../utils/auth.js';
import {
  calculateProjectBudgetSummary,
  recalculateProjectBudget
} from '../services/budgetService.js';
import { removeApprovedExpenseProof } from '../services/paymentProofCleanup.js';

async function resolveExpenses(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('employeeId', 'name email department')
      .populate('projectId', 'name code status budget remainingBudget')
      .populate('audioSessionId', 'sessionCode status uploadedAt audioDeleted')
      .populate('reviewedBy', 'name email');
  }
  if (current && typeof current.sort === 'function') {
    current = current.sort({ createdAt: -1, expenseDate: -1 });
  }
  return await current;
}

async function resolveSorted(query, sortSpec = { createdAt: -1 }) {
  let current = query;
  if (current && typeof current.sort === 'function') {
    current = current.sort(sortSpec);
  }
  return await current;
}

async function resolveProjectsWithPopulate(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current.populate('assignedEmployees', 'name email department');
  }
  if (current && typeof current.sort === 'function') {
    current = current.sort({ createdAt: -1 });
  }
  return await current;
}

/**
 * Creates admin-only routes protected by JWT auth and admin role middleware.
 */
export function createAdminRouter({
  UserModel = User,
  ProjectModel = Project,
  ExpenseModel = Expense,
  AudioSessionModel = AudioSession,
  paymentProofStorageDir,
  paymentProofCleanupFn = removeApprovedExpenseProof,
  blobClient,
  requireAuth,
  requireRole
}) {
  const router = express.Router();

  router.use(requireAuth, requireRole('admin'));

  async function applyExpenseDecision({
    expenseId,
    decision,
    adminUser,
    note = '',
    rejectionReason = '',
    session
  }) {
    if (!mongoose.Types.ObjectId.isValid(expenseId)) {
      throw Object.assign(new Error('Invalid expense ID'), { statusCode: 400 });
    }

    let expenseQuery = ExpenseModel.findById(expenseId);
    if (session && typeof expenseQuery?.session === 'function') {
      expenseQuery = expenseQuery.session(session);
    }
    const expense = await expenseQuery;
    if (!expense || expense.isDeleted) {
      throw Object.assign(new Error('Expense record not found'), { statusCode: 404 });
    }

    if (expense.status !== 'pending') {
      throw Object.assign(
        new Error(`Expense "${expense.description || expense.name}" has already been ${expense.status}`),
        { statusCode: 400 }
      );
    }

    const now = new Date();
    if (decision === 'approve') {
      expense.status = 'approved';
      expense.rejectionReason = '';
      expense.reviewedBy = adminUser.id;
      expense.reviewedAt = now;
      expense.proofCleanupPending = Boolean(expense.proofFilename);
      expense.auditHistory.push({
        action: 'approved',
        actorId: adminUser.id,
        actorRole: 'admin',
        note: note || 'Approved by admin',
        changes: { fromStatus: 'pending', toStatus: 'approved' },
        timestamp: now
      });
    } else {
      const trimmedReason = typeof rejectionReason === 'string' ? rejectionReason.trim() : '';
      if (!trimmedReason) {
        throw Object.assign(new Error('A rejection reason is required'), { statusCode: 400 });
      }
      expense.status = 'rejected';
      expense.rejectionReason = trimmedReason;
      expense.reviewedBy = adminUser.id;
      expense.reviewedAt = now;
      expense.auditHistory.push({
        action: 'rejected',
        actorId: adminUser.id,
        actorRole: 'admin',
        note: trimmedReason,
        changes: { fromStatus: 'pending', toStatus: 'rejected', rejectionReason: trimmedReason },
        timestamp: now
      });
    }

    if (session) {
      await expense.save({ session });
    } else {
      await expense.save();
    }
    return expense;
  }

  async function applyExpenseDecisions(decisions) {
    const applyAll = async (session) => {
      const updatedExpenses = [];
      const affectedProjectIds = new Set();
      for (const decision of decisions) {
        const updated = await applyExpenseDecision({ ...decision, session });
        updatedExpenses.push(updated);
        affectedProjectIds.add(String(updated.projectId));
      }

      const projectBudgets = {};
      for (const projectId of affectedProjectIds) {
        projectBudgets[projectId] = await recalculateProjectBudget(projectId, {
          ProjectModel,
          ExpenseModel,
          session
        });
      }
      return { updatedExpenses, projectBudgets };
    };

    const canUseMongoTx =
      mongoose.connection?.readyState === 1 &&
      ExpenseModel.db === mongoose.connection &&
      ProjectModel.db === mongoose.connection;
    if (!canUseMongoTx) return applyAll(null);

    const mongoSession = await mongoose.startSession();
    try {
      let result;
      await mongoSession.withTransaction(async () => {
        result = await applyAll(mongoSession);
      });
      return result;
    } finally {
      await mongoSession.endSession();
    }
  }

  async function cleanupApprovedProofs(expenses) {
    for (const expense of expenses) {
      if (expense.status === 'approved' && expense.proofFilename) {
        await paymentProofCleanupFn(expense, {
          ExpenseModel,
          directory: paymentProofStorageDir,
          blobClient
        });
      }
    }
  }

  router.get('/expenses', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };

      if (req.query.employeeId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.employeeId)) {
          return res.status(400).json({ ok: false, error: 'Invalid employeeId filter' });
        }
        filter.employeeId = req.query.employeeId;
      }

      if (req.query.projectId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.projectId)) {
          return res.status(400).json({ ok: false, error: 'Invalid projectId filter' });
        }
        filter.projectId = req.query.projectId;
      }

      if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) {
        filter.status = req.query.status;
      }

      if (req.query.submissionSource && ['voice', 'manual'].includes(req.query.submissionSource)) {
        filter.submissionSource = req.query.submissionSource;
      }

      if (req.query.category && typeof req.query.category === 'string') {
        filter.category = req.query.category.trim();
      }

      if (req.query.month && typeof req.query.month === 'string') {
        const monthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(req.query.month.trim());
        if (!monthMatch) {
          return res.status(400).json({ ok: false, error: 'Invalid month filter (expected YYYY-MM)' });
        }
        const year = Number(monthMatch[1]);
        const monthIndex = Number(monthMatch[2]) - 1;
        filter.expenseDate = {
          $gte: new Date(year, monthIndex, 1, 0, 0, 0, 0),
          $lte: new Date(year, monthIndex + 1, 0, 23, 59, 59, 999)
        };
      } else if (req.query.startDate || req.query.endDate) {
        filter.expenseDate = {};
        if (req.query.startDate) {
          const start = new Date(req.query.startDate);
          if (Number.isNaN(start.getTime())) {
            return res.status(400).json({ ok: false, error: 'Invalid startDate filter' });
          }
          filter.expenseDate.$gte = start;
        }
        if (req.query.endDate) {
          const end = new Date(req.query.endDate);
          if (Number.isNaN(end.getTime())) {
            return res.status(400).json({ ok: false, error: 'Invalid endDate filter' });
          }
          end.setHours(23, 59, 59, 999);
          filter.expenseDate.$lte = end;
        }
      }

      const expenses = await resolveExpenses(ExpenseModel.find(filter));
      return res.status(200).json({
        ok: true,
        expenses
      });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/expenses/:id/approve', async (req, res, next) => {
    try {
      const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
      const { updatedExpenses, projectBudgets } = await applyExpenseDecisions([
        {
          expenseId: req.params.id,
          decision: 'approve',
          adminUser: req.user,
          note
        }
      ]);
      const expense = updatedExpenses[0];
      await cleanupApprovedProofs(updatedExpenses);

      const populated = await resolveExpenses(ExpenseModel.find({ _id: expense._id }));
      return res.status(200).json({
        ok: true,
        expense: populated[0] || expense,
        projectBudget: projectBudgets[String(expense.projectId)]
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  router.patch('/expenses/:id/reject', async (req, res, next) => {
    try {
      const rejectionReason =
        typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';
      const { updatedExpenses, projectBudgets } = await applyExpenseDecisions([
        {
          expenseId: req.params.id,
          decision: 'reject',
          adminUser: req.user,
          rejectionReason
        }
      ]);
      const expense = updatedExpenses[0];

      const populated = await resolveExpenses(ExpenseModel.find({ _id: expense._id }));
      return res.status(200).json({
        ok: true,
        expense: populated[0] || expense,
        projectBudget: projectBudgets[String(expense.projectId)]
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  router.patch('/expenses/bulk-review', async (req, res, next) => {
    try {
      const { expenseIds, decision, note = '', rejectionReason = '' } = req.body || {};
      if (!Array.isArray(expenseIds) || expenseIds.length === 0) {
        return res.status(400).json({ ok: false, error: 'Select at least one expense to review' });
      }
      if (!['approve', 'reject'].includes(decision)) {
        return res.status(400).json({ ok: false, error: 'Decision must be approve or reject' });
      }
      if (decision === 'reject' && (!rejectionReason || !String(rejectionReason).trim())) {
        return res.status(400).json({ ok: false, error: 'A rejection reason is required' });
      }

      const { updatedExpenses, projectBudgets } = await applyExpenseDecisions(
        expenseIds.map((expenseId) => ({
          expenseId,
          decision,
          adminUser: req.user,
          note: typeof note === 'string' ? note.trim() : '',
          rejectionReason: typeof rejectionReason === 'string' ? rejectionReason.trim() : ''
        }))
      );
      if (decision === 'approve') await cleanupApprovedProofs(updatedExpenses);

      return res.status(200).json({
        ok: true,
        updatedCount: updatedExpenses.length,
        expenses: updatedExpenses,
        projectBudgets
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  router.get('/audio-expenses/:sessionId', async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      let session = null;
      if (mongoose.Types.ObjectId.isValid(sessionId)) {
        session = await AudioSessionModel.findById(sessionId);
      }
      if (!session) {
        session = await AudioSessionModel.findOne({ sessionCode: sessionId });
      }
      if (!session) {
        return res.status(404).json({ ok: false, error: 'Audio session not found' });
      }

      if (typeof session.populate === 'function') {
        await session.populate('employeeId', 'name email department');
        await session.populate('projectId', 'name code budget remainingBudget');
      }

      const expenses = await resolveExpenses(
        ExpenseModel.find({ audioSessionId: session._id, isDeleted: false })
      );

      const projectBudget = session.projectId
        ? await calculateProjectBudgetSummary(session.projectId, { ExpenseModel })
        : null;

      return res.status(200).json({
        ok: true,
        session,
        expenses,
        projectBudget
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/projects', async (_req, res, next) => {
    try {
      const projects = await resolveProjectsWithPopulate(ProjectModel.find({}));
      const enriched = await Promise.all(
        projects.map(async (project) => {
          const summary = await calculateProjectBudgetSummary(project, { ExpenseModel });
          const plain = typeof project.toObject === 'function' ? project.toObject() : { ...project };
          return {
            ...plain,
            ...summary
          };
        })
      );
      return res.status(200).json({
        ok: true,
        projects: enriched
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/projects', async (req, res, next) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const budget = Number(req.body?.budget);
      const assignedEmployees = Array.isArray(req.body?.assignedEmployees)
        ? req.body.assignedEmployees.filter((id) => mongoose.Types.ObjectId.isValid(id))
        : [];

      if (!name || !code) {
        return res.status(400).json({ ok: false, error: 'Project name and code are required' });
      }
      if (!Number.isFinite(budget) || budget < 0) {
        return res.status(400).json({ ok: false, error: 'Project budget must be a non-negative number' });
      }

      const project = await ProjectModel.create({
        name,
        code,
        description,
        budget,
        remainingBudget: budget,
        availableBudgetAfterPending: budget,
        assignedEmployees,
        createdBy: req.user.id,
        status: 'active'
      });

      return res.status(201).json({
        ok: true,
        project
      });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({ ok: false, error: 'A project with this code already exists' });
      }
      return next(err);
    }
  });

  router.patch('/projects/:id/assign', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ ok: false, error: 'Invalid project ID' });
      }

      const employeeIds = Array.isArray(req.body?.assignedEmployees)
        ? req.body.assignedEmployees.filter((empId) => mongoose.Types.ObjectId.isValid(empId))
        : null;
      if (!employeeIds) {
        return res.status(400).json({ ok: false, error: 'assignedEmployees array is required' });
      }

      const project = await ProjectModel.findByIdAndUpdate(
        id,
        { $set: { assignedEmployees: employeeIds } },
        { new: true }
      ).populate('assignedEmployees', 'name email department');

      if (!project) {
        return res.status(404).json({ ok: false, error: 'Project not found' });
      }

      const summary = await calculateProjectBudgetSummary(project, { ExpenseModel });
      return res.status(200).json({
        ok: true,
        project: {
          ...project.toObject(),
          ...summary
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/users', async (_req, res, next) => {
    try {
      const users = await resolveSorted(UserModel.find({}));
      return res.status(200).json({
        ok: true,
        users: users.map(toSafeUser)
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/dashboard', async (_req, res, next) => {
    try {
      const [users, rawProjects, expenses] = await Promise.all([
        resolveSorted(UserModel.find({})),
        resolveProjectsWithPopulate(ProjectModel.find({})),
        resolveExpenses(ExpenseModel.find({ isDeleted: false }))
      ]);

      const projects = await Promise.all(
        rawProjects.map(async (project) => {
          const summary = await calculateProjectBudgetSummary(project, { ExpenseModel });
          const plain = typeof project.toObject === 'function' ? project.toObject() : { ...project };
          return {
            ...plain,
            ...summary
          };
        })
      );

      let audioSessions = [];
      if (AudioSessionModel !== AudioSession || mongoose.connection.readyState === 1) {
        let sessionsQuery = AudioSessionModel.find({});
        if (sessionsQuery && typeof sessionsQuery.populate === 'function') {
          sessionsQuery = sessionsQuery
            .populate('employeeId', 'name email')
            .populate('projectId', 'name code');
        }
        if (sessionsQuery && typeof sessionsQuery.sort === 'function') {
          sessionsQuery = sessionsQuery.sort({ uploadedAt: -1 });
        }
        audioSessions = await sessionsQuery;
      }

      const employees = users.filter((u) => u.role === 'employee');
      const pendingExpenses = expenses.filter((e) => e.status === 'pending');

      return res.status(200).json({
        ok: true,
        summary: {
          employeesCount: employees.length,
          projectsCount: projects.length,
          expensesCount: expenses.length,
          pendingCount: pendingExpenses.length,
          pendingAmount: pendingExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)
        },
        employees: employees.map(toSafeUser),
        projects,
        expenses,
        audioSessions
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
```

### `server/src/routes/audioExpenseRoutes.js`

```javascript
import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { AudioSession } from '../models/AudioSession.js';
import { Expense } from '../models/Expense.js';
import { Project } from '../models/Project.js';
import {
  deleteTempAudioFile,
  normalizeAudioMimeType,
  readTempAudioBuffer,
  sanitizeOriginalFilename,
  saveTempAudioBuffer
} from '../services/audioStorage.js';
import { isBlobUrl } from '../services/blobStorage.js';
import {
  buildPaymentProofFilename,
  deletePaymentProofFile,
  getPaymentProofExtension,
  hasValidPaymentProofBufferSignature,
  hasValidPaymentProofSignature,
  resolvePaymentProofPath,
  sanitizePaymentProofName,
  savePaymentProofBuffer
} from '../services/paymentProofStorage.js';
import { recalculateProjectBudget } from '../services/budgetService.js';
import { MAX_PROOF_FILES_PER_CONFIRMATION } from '../middleware/paymentProofUpload.js';

const VALID_PAYMENT_TYPES = new Set(['UPI / GPay', 'Cash', 'Bank Transfer', 'Card', 'Other']);

function isEmployeeAssignedToProject(project, userId) {
  if (!project || !Array.isArray(project.assignedEmployees)) {
    return false;
  }
  return project.assignedEmployees.some((emp) => {
    const id = emp && typeof emp === 'object' && emp._id ? emp._id : emp;
    return String(id) === String(userId);
  });
}

async function generateSessionCode(AudioSessionModel) {
  const count =
    typeof AudioSessionModel.countDocuments === 'function'
      ? await AudioSessionModel.countDocuments()
      : 0;
  const seq = String(count + 1).padStart(3, '0');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `AUD${seq}-${suffix}`;
}

async function findSessionByIdOrCode(AudioSessionModel, sessionId) {
  if (mongoose.Types.ObjectId.isValid(sessionId)) {
    const byId = await AudioSessionModel.findById(sessionId);
    if (byId) return byId;
  }
  return AudioSessionModel.findOne({ sessionCode: sessionId });
}

function validateConfirmedExpenses(rawExpenses) {
  if (!Array.isArray(rawExpenses) || rawExpenses.length === 0) {
    throw Object.assign(new Error('At least one expense item is required to confirm'), {
      statusCode: 400
    });
  }
  if (rawExpenses.length > MAX_PROOF_FILES_PER_CONFIRMATION) {
    throw Object.assign(new Error(`A maximum of ${MAX_PROOF_FILES_PER_CONFIRMATION} expenses can be submitted at once`), {
      statusCode: 400
    });
  }

  return rawExpenses.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw Object.assign(new Error(`Invalid expense row at position ${idx + 1}`), {
        statusCode: 400
      });
    }

    const category = typeof item.category === 'string' ? item.category.trim() : '';
    const description = typeof item.description === 'string' ? item.description.trim() : '';
    const amount = Number(item.amount);
    const currencyRaw =
      item.currency === undefined || item.currency === null || item.currency === ''
        ? 'INR'
        : typeof item.currency === 'string'
          ? item.currency.trim()
          : '';
    const paymentType = item.paymentType || 'Other';
    const parsedDate = item.expenseDate ? new Date(item.expenseDate) : null;

    if (!category) {
      throw Object.assign(new Error(`Expense row ${idx + 1} requires a category`), {
        statusCode: 400
      });
    }
    if (!description) {
      throw Object.assign(new Error(`Expense row ${idx + 1} requires a description`), {
        statusCode: 400
      });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      throw Object.assign(
        new Error(`Expense row ${idx + 1} (${description}) must have an amount greater than 0`),
        { statusCode: 400 }
      );
    }
    if (!/^[A-Za-z]{3}$/.test(currencyRaw)) {
      throw Object.assign(new Error(`Expense row ${idx + 1} has an invalid currency`), {
        statusCode: 400
      });
    }
    if (!VALID_PAYMENT_TYPES.has(paymentType)) {
      throw Object.assign(new Error(`Expense row ${idx + 1} has an invalid payment method`), {
        statusCode: 400
      });
    }
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      throw Object.assign(new Error(`Expense row ${idx + 1} has an invalid date`), {
        statusCode: 400
      });
    }

    return {
      category: category.slice(0, 60),
      description: description.slice(0, 200),
      amount: Math.round(amount * 100) / 100,
      currency: currencyRaw.toUpperCase(),
      paymentType,
      expenseDate: parsedDate,
      uncertain: Boolean(item.uncertain),
      uncertaintyReason:
        typeof item.uncertaintyReason === 'string' ? item.uncertaintyReason.trim().slice(0, 200) : ''
    };
  });
}

function parseConfirmedExpenses(body) {
  let expenses = body?.expenses;
  if (typeof expenses === 'string') {
    try {
      expenses = JSON.parse(expenses);
    } catch {
      throw Object.assign(new Error('Expense details must be valid JSON'), { statusCode: 400 });
    }
  }
  return expenses;
}

async function cleanupUploadedProofFiles(files = [], directory, blobClient) {
  for (const file of files) {
    if (!file?.filename) continue;
    try {
      await deletePaymentProofFile(file.filename, directory, { blobClient });
    } catch (error) {
      const code = String(error?.code || error?.name || 'UnknownError').replace(/[^a-zA-Z0-9_-]/g, '');
      console.error(`Uncommitted payment proof cleanup failed (${code}).`);
    }
  }
}

/**
 * Creates employee voice-to-expense workflow routes.
 */
export function createAudioExpenseRouter({
  AudioSessionModel = AudioSession,
  ExpenseModel = Expense,
  ProjectModel = Project,
  audioUploadMiddleware,
  paymentProofUploadMiddleware = (_req, _res, next) => next(),
  audioUploadDir,
  paymentProofStorageDir,
  blobClient,
  geminiService,
  audioRetentionPolicy = 'delete_after_extract',
  requireAuth
}) {
  const router = express.Router();
  router.use(requireAuth);

  const verifyProofUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter(_req, file, callback) {
      if (!getPaymentProofExtension(file.mimetype, file.originalname)) {
        const error = new Error('Upload a PDF, JPG, JPEG, PNG, or WEBP payment proof.');
        error.statusCode = 400;
        return callback(error);
      }
      return callback(null, true);
    }
  }).single('proof');

  function handleVerifyProofUpload(req, res, next) {
    verifyProofUpload(req, res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          ok: false,
          error: 'Payment proof is too large. Maximum allowed size is 10 MB.'
        });
      }
      return res.status(error.statusCode || 400).json({
        ok: false,
        error: error.message || 'Invalid payment proof upload'
      });
    });
  }

  router.post('/verify-proof', handleVerifyProofUpload, async (req, res, next) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({
          ok: false,
          error: 'Please upload a payment proof image or PDF to verify.'
        });
      }

      if (!hasValidPaymentProofBufferSignature(file.buffer.subarray(0, 12), file.mimetype)) {
        return res.status(400).json({
          ok: false,
          error: 'The file contents do not match the selected image or PDF type.'
        });
      }

      const expectedAmount = Number(req.body?.expectedAmount);
      if (!Number.isFinite(expectedAmount) || expectedAmount <= 0) {
        return res.status(400).json({
          ok: false,
          error: 'Enter a valid expense amount greater than 0 before verifying proof.'
        });
      }
      const expectedCurrency =
        typeof req.body?.expectedCurrency === 'string' && /^[A-Za-z]{3}$/.test(req.body.expectedCurrency.trim())
          ? req.body.expectedCurrency.trim().toUpperCase()
          : 'INR';

      if (typeof geminiService?.verifyPaymentProofAmount !== 'function') {
        return res.status(503).json({
          ok: false,
          error: 'Payment proof verification service is unavailable.'
        });
      }

      const verification = await geminiService.verifyPaymentProofAmount({
        buffer: file.buffer,
        mimeType: file.mimetype,
        expectedAmount,
        expectedCurrency
      });

      return res.status(200).json({
        ok: true,
        verification
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      let query = AudioSessionModel.find({ employeeId: req.user.id });
      if (query && typeof query.populate === 'function') {
        query = query.populate('projectId', 'name code status');
      }
      if (query && typeof query.sort === 'function') {
        query = query.sort({ uploadedAt: -1, createdAt: -1 });
      }
      const sessions = await query;
      return res.status(200).json({ ok: true, sessions });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/upload', audioUploadMiddleware, async (req, res, next) => {
    const uploadedFile = req.file;
    let storedTempFilePath = uploadedFile?.path || '';
    const cleanupUploaded = async () => {
      if (storedTempFilePath) {
        await deleteTempAudioFile(storedTempFilePath, { blobClient });
      }
    };

    try {
      if (!uploadedFile) {
        return res.status(400).json({
          ok: false,
          error: 'Please record or choose an audio file to upload.'
        });
      }

      if (!uploadedFile.size || uploadedFile.size <= 0) {
        await cleanupUploaded();
        return res.status(400).json({
          ok: false,
          error: 'The uploaded audio recording is empty.'
        });
      }

      const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
      if (!projectId || !mongoose.Types.ObjectId.isValid(projectId)) {
        await cleanupUploaded();
        return res.status(400).json({
          ok: false,
          error: 'Please select a valid project.'
        });
      }

      const project = await ProjectModel.findById(projectId);
      if (!project) {
        await cleanupUploaded();
        return res.status(404).json({
          ok: false,
          error: 'Selected project was not found.'
        });
      }

      if (project.status !== 'active') {
        await cleanupUploaded();
        return res.status(400).json({
          ok: false,
          error: 'Expenses can only be submitted to active projects.'
        });
      }

      if (!isEmployeeAssignedToProject(project, req.user.id)) {
        await cleanupUploaded();
        return res.status(403).json({
          ok: false,
          error: 'You are not assigned to this project.'
        });
      }

      const rawIdempotencyKey =
        req.headers['idempotency-key'] || req.body?.idempotencyKey || null;
      const idempotencyKey =
        typeof rawIdempotencyKey === 'string' && rawIdempotencyKey.trim()
          ? rawIdempotencyKey.trim().slice(0, 100)
          : null;

      if (idempotencyKey) {
        const existing = await AudioSessionModel.findOne({
          employeeId: req.user.id,
          idempotencyKey
        });
        if (existing) {
          await cleanupUploaded();
          return res.status(200).json({
            ok: true,
            duplicate: true,
            session: existing
          });
        }
      }

      const sessionCode = await generateSessionCode(AudioSessionModel);
      const mimeType =
        normalizeAudioMimeType(uploadedFile.mimetype, uploadedFile.originalname) ||
        uploadedFile.mimetype;

      if (!storedTempFilePath && uploadedFile.buffer) {
        storedTempFilePath = await saveTempAudioBuffer({
          buffer: uploadedFile.buffer,
          mimeType,
          originalName: uploadedFile.originalname,
          uploadDir: audioUploadDir,
          blobClient
        });
      }

      const session = await AudioSessionModel.create({
        sessionCode,
        employeeId: req.user.id,
        projectId: project._id || project.id,
        idempotencyKey,
        originalFilename: sanitizeOriginalFilename(uploadedFile.originalname),
        mimeType,
        fileSizeBytes: uploadedFile.size,
        tempFilePath: storedTempFilePath,
        status: 'uploaded',
        uploadedAt: new Date()
      });

      return res.status(201).json({
        ok: true,
        session
      });
    } catch (err) {
      await cleanupUploaded();
      if (err?.code === 11000 && (req.headers['idempotency-key'] || req.body?.idempotencyKey)) {
        const key = String(req.headers['idempotency-key'] || req.body?.idempotencyKey).trim();
        const existing = await AudioSessionModel.findOne({
          employeeId: req.user.id,
          idempotencyKey: key
        });
        if (existing) {
          return res.status(200).json({ ok: true, duplicate: true, session: existing });
        }
      }
      return next(err);
    }
  });

  router.post('/:sessionId/process', async (req, res, next) => {
    let session = null;
    try {
      session = await findSessionByIdOrCode(AudioSessionModel, req.params.sessionId);
      if (!session) {
        return res.status(404).json({ ok: false, error: 'Audio session not found' });
      }

      if (String(session.employeeId) !== String(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only process your own audio sessions'
        });
      }

      if (session.status === 'confirmed') {
        return res.status(409).json({
          ok: false,
          error: 'This audio session has already been confirmed and saved.'
        });
      }

      if (session.status === 'extracted' && !req.body?.forceReprocess) {
        return res.status(200).json({
          ok: true,
          session
        });
      }

      if (!session.tempFilePath) {
        return res.status(400).json({
          ok: false,
          error: 'Temporary audio has already been deleted after transcription and extraction.'
        });
      }

      const project = await ProjectModel.findById(session.projectId);
      if (!project || !isEmployeeAssignedToProject(project, req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'You are no longer assigned to the selected project.'
        });
      }

      session.status = 'processing';
      session.errorMessage = '';
      await session.save();

      const audioBuffer = isBlobUrl(session.tempFilePath)
        ? await readTempAudioBuffer(session.tempFilePath, { blobClient })
        : undefined;

      const extracted = await geminiService.processAudioFile({
        filePath: session.tempFilePath,
        buffer: audioBuffer,
        mimeType: session.mimeType,
        projectName: project.name,
        referenceDate: session.uploadedAt || new Date()
      });

      session.transcript = extracted.transcript;
      session.detectedLanguages = extracted.detectedLanguages;
      session.extractedExpenses = extracted.expenses;
      session.extractedTotalAmount = extracted.totalAmount;
      session.uncertainFlags = extracted.uncertainFlags;
      session.status = 'extracted';
      session.processedAt = new Date();
      session.errorMessage = '';

      if (audioRetentionPolicy !== 'retain' && session.tempFilePath) {
        try {
          const deletion = await deleteTempAudioFile(session.tempFilePath, { blobClient });
          session.audioDeleted = deletion.deleted;
          session.audioDeletedAt = deletion.deletedAt;
          session.audioDeletionError = deletion.error;
          if (deletion.deleted) {
            session.tempFilePath = '';
          }
        } catch (cleanupError) {
          const code = String(cleanupError?.code || cleanupError?.name || 'UnknownError').replace(/[^a-zA-Z0-9_-]/g, '');
          console.error(`Extracted audio cleanup failed (${code}).`);
        }
      }

      await session.save();

      return res.status(200).json({
        ok: true,
        session
      });
    } catch (err) {
      if (session) {
        session.status = 'failed';
        session.errorMessage = err.message || 'Audio processing failed';
        await session.save().catch(() => {});
      }
      console.error('Audio processing failed:', {
        sessionId: req.params.sessionId,
        error: err.message
      });
      const statusCode = err.isTimeout ? 504 : err.statusCode || 422;
      return res.status(statusCode).json({
        ok: false,
        error: err.message || 'Unable to process audio with AI',
        session
      });
    }
  });

  router.get('/:sessionId', async (req, res, next) => {
    try {
      let session = await findSessionByIdOrCode(AudioSessionModel, req.params.sessionId);
      if (!session) {
        return res.status(404).json({ ok: false, error: 'Audio session not found' });
      }

      if (req.user.role !== 'admin' && String(session.employeeId) !== String(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only view your own audio sessions'
        });
      }

      if (typeof session.populate === 'function') {
        await session.populate('projectId', 'name code budget remainingBudget');
      }

      let expQuery = ExpenseModel.find({ audioSessionId: session._id, isDeleted: false });
      if (expQuery && typeof expQuery.populate === 'function') {
        expQuery = expQuery.populate('projectId', 'name code');
      }
      if (expQuery && typeof expQuery.sort === 'function') {
        expQuery = expQuery.sort({ createdAt: 1 });
      }
      const expenses = await expQuery;

      return res.status(200).json({
        ok: true,
        session,
        expenses
      });
    } catch (err) {
      return next(err);
    }
  });

  async function preflightConfirmation(req, res, next) {
    try {
      const session = await findSessionByIdOrCode(AudioSessionModel, req.params.sessionId);
      if (!session) {
        return res.status(404).json({ ok: false, error: 'Audio session not found' });
      }
      if (String(session.employeeId) !== String(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only confirm your own audio sessions'
        });
      }
      if (session.status === 'confirmed') {
        const existingExpenses = await ExpenseModel.find({
          audioSessionId: session._id,
          isDeleted: false
        });
        return res.status(200).json({
          ok: true,
          alreadyConfirmed: true,
          session,
          expenses: existingExpenses
        });
      }
      if (session.status === 'confirming') {
        return res.status(409).json({
          ok: false,
          error: 'Confirmation is already in progress for this audio session.'
        });
      }
      if (session.status !== 'extracted') {
        return res.status(400).json({
          ok: false,
          error: 'Audio must be processed and extracted before confirming expenses.'
        });
      }
      const project = await ProjectModel.findById(session.projectId);
      if (!project || project.status !== 'active' || !isEmployeeAssignedToProject(project, req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'You are not assigned to an active project for this session.'
        });
      }
      req.confirmationSession = session;
      return next();
    } catch (error) {
      return next(error);
    }
  }

  router.post(
    '/:sessionId/confirm',
    preflightConfirmation,
    paymentProofUploadMiddleware,
    async (req, res, next) => {
      let session = req.confirmationSession;
      let claimedLock = false;
      let committed = false;
      let createdExpenses = [];
      const savedProofFiles = [];

      try {
        const validatedItems = validateConfirmedExpenses(parseConfirmedExpenses(req.body));
        const proofsByIndex = new Map();
        for (const file of req.files || []) {
          const match = /^proof_(\d+)$/.exec(file.fieldname);
          const expenseIndex = match ? Number(match[1]) : -1;
          if (expenseIndex < 0 || expenseIndex >= validatedItems.length || proofsByIndex.has(expenseIndex)) {
            throw Object.assign(new Error('Each payment proof must belong to one expense row'), {
              statusCode: 400
            });
          }

          if (file.buffer) {
            if (!hasValidPaymentProofBufferSignature(file.buffer.subarray(0, 12), file.mimetype)) {
              throw Object.assign(
                new Error('The file contents do not match the selected image or PDF type'),
                { statusCode: 400 }
              );
            }
            if (!file.filename) {
              file.filename = buildPaymentProofFilename(file.mimetype, file.originalname);
            }
          } else {
            savedProofFiles.push(file);
            const filePath = resolvePaymentProofPath(file.filename, paymentProofStorageDir);
            if (!(await hasValidPaymentProofSignature(filePath, file.mimetype))) {
              throw Object.assign(
                new Error('The file contents do not match the selected image or PDF type'),
                { statusCode: 400 }
              );
            }
          }

          proofsByIndex.set(expenseIndex, file);
        }

        for (let index = 0; index < validatedItems.length; index += 1) {
          const item = validatedItems[index];
          const file = proofsByIndex.get(index);
          if (!file) {
            throw Object.assign(
              new Error(`Row ${index + 1} (${item.description}): payment proof is mandatory before submitting.`),
              { statusCode: 400 }
            );
          }

          if (typeof geminiService?.verifyPaymentProofAmount === 'function') {
            const verification = file.buffer
              ? await geminiService.verifyPaymentProofAmount({
                  buffer: file.buffer,
                  mimeType: file.mimetype,
                  expectedAmount: item.amount,
                  expectedCurrency: item.currency
                })
              : await geminiService.verifyPaymentProofAmount({
                  filePath: resolvePaymentProofPath(file.filename, paymentProofStorageDir),
                  mimeType: file.mimetype,
                  expectedAmount: item.amount,
                  expectedCurrency: item.currency
                });
            if (!verification?.amountVisible || verification.detectedAmount === null) {
              throw Object.assign(
                new Error(
                  `Row ${index + 1} (${item.description}): could not detect a paid amount on the uploaded payment proof.`
                ),
                { statusCode: 400 }
              );
            }
            if (!verification.matches) {
              throw Object.assign(
                new Error(
                  `Row ${index + 1} (${item.description}): uploaded payment proof shows ${verification.currency || item.currency} ${verification.detectedAmount}, which does not match expense amount ${item.currency} ${item.amount}.`
                ),
                { statusCode: 400 }
              );
            }
          }
        }

        for (const file of proofsByIndex.values()) {
          if (file.buffer) {
            await savePaymentProofBuffer({
              buffer: file.buffer,
              filename: file.filename,
              mimeType: file.mimetype,
              directory: paymentProofStorageDir,
              blobClient
            });
            savedProofFiles.push(file);
          }
        }

        const confirmKey =
          typeof req.body?.confirmIdempotencyKey === 'string' && req.body.confirmIdempotencyKey.trim()
            ? req.body.confirmIdempotencyKey.trim().slice(0, 100)
            : null;

        if (typeof AudioSessionModel.findOneAndUpdate === 'function') {
          const locked = await AudioSessionModel.findOneAndUpdate(
            { _id: session._id, status: 'extracted' },
            { $set: { status: 'confirming', confirmIdempotencyKey: confirmKey } },
            { new: true }
          );
          if (!locked) {
            const refreshed = await AudioSessionModel.findById(session._id);
            await cleanupUploadedProofFiles(req.files, paymentProofStorageDir);
            if (refreshed?.status === 'confirmed') {
              const existingExpenses = await ExpenseModel.find({
                audioSessionId: session._id,
                isDeleted: false
              });
              return res.status(200).json({
                ok: true,
                alreadyConfirmed: true,
                session: refreshed,
                expenses: existingExpenses
              });
            }
            return res.status(409).json({
              ok: false,
              error: 'Audio session confirmation could not acquire lock; please retry.'
            });
          }
          session = locked;
          claimedLock = true;
        } else {
          session.status = 'confirming';
          session.confirmIdempotencyKey = confirmKey;
          claimedLock = true;
        }

        const docsToInsert = validatedItems.map((item, index) => {
          const file = proofsByIndex.get(index);
          const proof = file
            ? {
                proofMimeType: file.mimetype,
                proofFilename: file.filename,
                proofOriginalName: sanitizePaymentProofName(file.originalname),
                proofSize: file.size,
                proofUploadedAt: new Date()
              }
            : {};
          return {
            _id: new mongoose.Types.ObjectId(),
            employeeId: req.user.id,
            projectId: session.projectId,
            audioSessionId: session._id,
            voiceBatchId: session.sessionCode,
            transcript: session.transcript,
            name: `${item.category}: ${item.description}`.slice(0, 100),
            paymentType: item.paymentType,
            category: item.category,
            amount: item.amount,
            currency: item.currency,
            expenseDate: item.expenseDate,
            description: item.description,
            submissionSource: 'voice',
            status: 'pending',
            flaggedForReview: item.uncertain,
            uncertaintyReason: item.uncertaintyReason,
            isDeleted: false,
            ...proof,
            auditHistory: [
              {
                action: 'created',
                actorId: req.user.id,
                actorRole: 'employee',
                note: `Confirmed from voice session ${session.sessionCode}`
              }
            ]
          };
        });
        for (const doc of docsToInsert) {
          if (doc.proofFilename) doc.proofUrl = `/api/expenses/${doc._id}/payment-proof`;
        }

        let projectBudget = null;
        const canUseMongoTx =
          mongoose.connection?.readyState === 1 &&
          ExpenseModel.db === mongoose.connection &&
          ProjectModel.db === mongoose.connection &&
          AudioSessionModel.db === mongoose.connection;

        if (canUseMongoTx) {
          const mongoSession = await mongoose.startSession();
          try {
            await mongoSession.withTransaction(async () => {
              createdExpenses = await ExpenseModel.insertMany(docsToInsert, {
                session: mongoSession,
                ordered: true
              });
              projectBudget = await recalculateProjectBudget(session.projectId, {
                ProjectModel,
                ExpenseModel,
                session: mongoSession
              });
              session.status = 'confirmed';
              session.confirmedAt = new Date();
              session.confirmedExpenseIds = createdExpenses.map((expense) => expense._id);
              session.errorMessage = '';
              await session.save({ session: mongoSession });
            });
          } finally {
            await mongoSession.endSession();
          }
        } else {
          for (const doc of docsToInsert) {
            createdExpenses.push(await ExpenseModel.create(doc));
          }
          projectBudget = await recalculateProjectBudget(session.projectId, {
            ProjectModel,
            ExpenseModel
          });
          session.status = 'confirmed';
          session.confirmedAt = new Date();
          session.confirmedExpenseIds = createdExpenses.map((expense) => expense._id || expense.id);
          session.errorMessage = '';
          await session.save();
        }
        committed = true;
        claimedLock = false;

        if (audioRetentionPolicy !== 'retain' && session.tempFilePath) {
          try {
            const deletion = await deleteTempAudioFile(session.tempFilePath, { blobClient });
            session.audioDeleted = deletion.deleted;
            session.audioDeletedAt = deletion.deletedAt;
            session.audioDeletionError = deletion.error;
            if (deletion.deleted) session.tempFilePath = '';
            await session.save();
          } catch (cleanupError) {
            const code = String(cleanupError?.code || cleanupError?.name || 'UnknownError').replace(/[^a-zA-Z0-9_-]/g, '');
            console.error(`Confirmed audio cleanup failed (${code}).`);
          }
        }

        return res.status(201).json({
          ok: true,
          session,
          expenses: createdExpenses,
          projectBudget
        });
      } catch (error) {
        if (!committed) {
          if (createdExpenses.length && typeof ExpenseModel.deleteMany === 'function') {
            try {
              await ExpenseModel.deleteMany({
                _id: { $in: createdExpenses.map((expense) => expense._id || expense.id) }
              });
              await recalculateProjectBudget(session.projectId, { ProjectModel, ExpenseModel });
            } catch (cleanupError) {
              const code = String(cleanupError?.code || cleanupError?.name || 'UnknownError').replace(/[^a-zA-Z0-9_-]/g, '');
              console.error(`Expense confirmation rollback failed (${code}).`);
            }
          }
          await cleanupUploadedProofFiles(savedProofFiles, paymentProofStorageDir, blobClient);
          if (claimedLock && session) {
            session.status = 'extracted';
            await session.save().catch(() => {});
          }
        }
        if (error.statusCode) {
          return res.status(error.statusCode).json({ ok: false, error: error.message });
        }
        return next(error);
      }
    }
  );

  return router;
}
```

### `server/src/routes/authRoutes.js`

```javascript
import express from 'express';
import { getDbStatus, isMongoConnectionError } from '../config/db.js';
import { createRequireDatabase } from '../middleware/dbReady.js';
import { User } from '../models/User.js';
import {
  hashPassword,
  isValidEmail,
  normalizeEmail,
  signAuthToken,
  toSafeUser,
  verifyPassword
} from '../utils/auth.js';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

/**
 * Creates authentication routes for employee registration/login and admin login.
 * @param {{ jwtSecret: string, jwtExpiresIn?: string, UserModel?: typeof User, requireAuth: express.RequestHandler, getDbStatusFn?: () => object }} options
 */
export function createAuthRouter({
  jwtSecret,
  jwtExpiresIn = '7d',
  UserModel = User,
  requireAuth,
  getDbStatusFn = getDbStatus
}) {
  const router = express.Router();
  const requireDatabase = createRequireDatabase({
    getConnection: () => UserModel.db,
    getDbStatusFn
  });

  async function handleRoleLogin(req, res, expectedRole, wrongRoleMessage) {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !isValidEmail(email) || !password) {
      return res.status(400).json({
        ok: false,
        errorCode: 'INVALID_INPUT',
        error: 'Valid email and password are required'
      });
    }

    let user;
    try {
      user = await UserModel.findOne({ email });
    } catch (err) {
      if (isMongoConnectionError(err, UserModel.db)) {
        return res.status(503).json({
          ok: false,
          errorCode: 'DATABASE_UNAVAILABLE',
          error: 'Database is unavailable. Check the MongoDB connection and try again.'
        });
      }
      throw err;
    }

    const isPasswordValid = await verifyPassword(password, user?.passwordHash);

    if (!user || !isPasswordValid) {
      return res.status(401).json({
        ok: false,
        errorCode: 'INVALID_CREDENTIALS',
        error: 'Invalid email or password'
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        ok: false,
        errorCode: 'ACCOUNT_DEACTIVATED',
        error: 'Account is deactivated'
      });
    }

    if (user.role !== expectedRole) {
      return res.status(403).json({
        ok: false,
        errorCode: 'FORBIDDEN_ROLE',
        error: wrongRoleMessage
      });
    }

    const token = signAuthToken(user, jwtSecret, jwtExpiresIn);
    return res.status(200).json({
      ok: true,
      token,
      user: toSafeUser(user)
    });
  }

  router.post('/employee/register', requireDatabase, async (req, res, next) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const email = normalizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const department =
        typeof req.body?.department === 'string' && req.body.department.trim()
          ? req.body.department.trim()
          : 'General';

      if (req.body?.role && req.body.role !== 'employee') {
        return res.status(403).json({
          ok: false,
          errorCode: 'FORBIDDEN_ROLE',
          error: 'Employee registration cannot assign admin privileges'
        });
      }

      if (name.length < 2 || name.length > 100) {
        return res.status(400).json({
          ok: false,
          errorCode: 'INVALID_INPUT',
          error: 'Name must be between 2 and 100 characters'
        });
      }

      if (!isValidEmail(email)) {
        return res.status(400).json({
          ok: false,
          errorCode: 'INVALID_INPUT',
          error: 'A valid email address is required'
        });
      }

      if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({
          ok: false,
          errorCode: 'INVALID_INPUT',
          error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`
        });
      }

      const existing = await UserModel.findOne({ email });
      if (existing) {
        return res.status(409).json({
          ok: false,
          errorCode: 'DUPLICATE_EMAIL',
          error: 'An account with this email already exists'
        });
      }

      const passwordHash = await hashPassword(password);
      const user = await UserModel.create({
        name,
        email,
        passwordHash,
        role: 'employee',
        department,
        isActive: true
      });

      const token = signAuthToken(user, jwtSecret, jwtExpiresIn);
      return res.status(201).json({
        ok: true,
        token,
        user: toSafeUser(user)
      });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({
          ok: false,
          errorCode: 'DUPLICATE_EMAIL',
          error: 'An account with this email already exists'
        });
      }
      return next(err);
    }
  });

  router.post('/employee/login', requireDatabase, async (req, res, next) => {
    try {
      return await handleRoleLogin(
        req,
        res,
        'employee',
        'Access denied: please use the Admin login portal'
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/admin/login', requireDatabase, async (req, res, next) => {
    try {
      return await handleRoleLogin(
        req,
        res,
        'admin',
        'Access denied: admin privileges required'
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireDatabase, requireAuth, (req, res) => {
    res.status(200).json({
      ok: true,
      user: req.user
    });
  });

  return router;
}
```

### `server/src/routes/expenseRoutes.js`

```javascript
import express from 'express';
import mongoose from 'mongoose';
import { Expense } from '../models/Expense.js';
import {
  readPaymentProofBuffer,
  resolvePaymentProofPath,
  sanitizePaymentProofName
} from '../services/paymentProofStorage.js';
import { isBlobStorageConfigured } from '../services/blobStorage.js';

async function resolveExpenseList(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('projectId', 'name code status budget remainingBudget')
      .populate('audioSessionId', 'sessionCode status uploadedAt audioDeleted')
      .populate('reviewedBy', 'name email');
  }
  if (current && typeof current.sort === 'function') {
    current = current.sort({ expenseDate: -1, createdAt: -1 });
  }
  return await current;
}

async function resolveSingleExpense(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('projectId', 'name code status budget remainingBudget')
      .populate('audioSessionId', 'sessionCode status uploadedAt transcript audioDeleted')
      .populate('reviewedBy', 'name email')
      .populate('auditHistory.actorId', 'name email role');
  }
  return await current;
}

function summarizeExpenses(expenses) {
  return expenses.reduce(
    (acc, item) => {
      const amount = Number(item.amount) || 0;
      acc.totalCount += 1;
      acc.totalAmount += amount;
      if (item.status === 'pending') acc.pendingAmount += amount;
      if (item.status === 'approved') acc.approvedAmount += amount;
      if (item.status === 'rejected') acc.rejectedAmount += amount;
      return acc;
    },
    {
      totalCount: 0,
      totalAmount: 0,
      pendingAmount: 0,
      approvedAmount: 0,
      rejectedAmount: 0
    }
  );
}

/**
 * Creates expense read routes with strict employee ownership isolation and filtering.
 * @param {{ ExpenseModel?: typeof Expense, paymentProofStorageDir?: string, requireAuth: express.RequestHandler }} options
 */
export function createExpenseRouter({
  ExpenseModel = Expense,
  paymentProofStorageDir,
  blobClient,
  requireAuth
}) {
  const router = express.Router();

  router.use(requireAuth);

  router.get('/:id/payment-proof', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid expense ID' });
      }

      const expense = await ExpenseModel.findById(req.params.id);
      if (!expense || expense.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Expense record not found' });
      }

      const ownerId =
        expense.employeeId && typeof expense.employeeId === 'object' && expense.employeeId._id
          ? String(expense.employeeId._id)
          : String(expense.employeeId);
      if (req.user.role !== 'admin' && ownerId !== String(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only access your own expense records'
        });
      }
      if (!expense.proofFilename) {
        return res.status(404).json({ ok: false, error: 'Payment proof not found' });
      }

      const safeName = sanitizePaymentProofName(expense.proofOriginalName);
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, no-store');

      if (!paymentProofStorageDir && (blobClient || isBlobStorageConfigured())) {
        try {
          const { buffer, contentType } = await readPaymentProofBuffer({
            filename: expense.proofFilename,
            directory: paymentProofStorageDir,
            blobClient
          });
          res.type(expense.proofMimeType || contentType || 'application/octet-stream');
          res.set('Content-Disposition', `attachment; filename="${safeName}"`);
          return res.status(200).send(buffer);
        } catch (err) {
          if (err?.code === 'ENOENT' || err?.name === 'BlobNotFoundError') {
            return res.status(404).json({ ok: false, error: 'Payment proof file not found' });
          }
          return next(err);
        }
      }

      const filePath = resolvePaymentProofPath(expense.proofFilename, paymentProofStorageDir);
      res.type(expense.proofMimeType || 'application/octet-stream');
      return res.download(
        filePath,
        safeName,
        (err) => {
          if (!err) return;
          if (res.headersSent) return next(err);
          if (err.code === 'ENOENT') {
            return res.status(404).json({ ok: false, error: 'Payment proof file not found' });
          }
          return next(err);
        }
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };

      if (req.user.role === 'employee') {
        filter.employeeId = req.user.id;
      } else if (req.query.employeeId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.employeeId)) {
          return res.status(400).json({ ok: false, error: 'Invalid employeeId filter' });
        }
        filter.employeeId = req.query.employeeId;
      }

      if (req.query.projectId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.projectId)) {
          return res.status(400).json({ ok: false, error: 'Invalid projectId filter' });
        }
        filter.projectId = req.query.projectId;
      }

      if (req.query.category && typeof req.query.category === 'string') {
        filter.category = req.query.category.trim();
      }

      if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) {
        filter.status = req.query.status;
      }

      if (req.query.submissionSource && ['voice', 'manual'].includes(req.query.submissionSource)) {
        filter.submissionSource = req.query.submissionSource;
      }

      if (req.query.startDate || req.query.endDate) {
        filter.expenseDate = {};
        if (req.query.startDate) {
          const start = new Date(req.query.startDate);
          if (Number.isNaN(start.getTime())) {
            return res.status(400).json({ ok: false, error: 'Invalid startDate filter' });
          }
          filter.expenseDate.$gte = start;
        }
        if (req.query.endDate) {
          const end = new Date(req.query.endDate);
          if (Number.isNaN(end.getTime())) {
            return res.status(400).json({ ok: false, error: 'Invalid endDate filter' });
          }
          end.setHours(23, 59, 59, 999);
          filter.expenseDate.$lte = end;
        }
      }

      const expenses = await resolveExpenseList(ExpenseModel.find(filter));

      // Overall summary for this user (unfiltered totals so KPI cards always reflect full status breakdown)
      const baseScope =
        req.user.role === 'employee'
          ? { employeeId: req.user.id, isDeleted: false }
          : { isDeleted: false };
      const allScoped = await ExpenseModel.find(baseScope);
      const summary = summarizeExpenses(allScoped);

      return res.status(200).json({
        ok: true,
        expenses,
        summary
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          ok: false,
          error: 'Invalid expense ID'
        });
      }

      const expense = await resolveSingleExpense(ExpenseModel.findById(id));
      if (!expense || expense.isDeleted) {
        return res.status(404).json({
          ok: false,
          error: 'Expense record not found'
        });
      }

      const ownerId =
        expense.employeeId && typeof expense.employeeId === 'object' && expense.employeeId._id
          ? String(expense.employeeId._id)
          : String(expense.employeeId);

      if (req.user.role !== 'admin' && ownerId !== String(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only access your own expense records'
        });
      }

      return res.status(200).json({
        ok: true,
        expense
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
```

### `server/src/routes/projectRoutes.js`

```javascript
import express from 'express';
import { Project } from '../models/Project.js';
import { Expense } from '../models/Expense.js';
import { calculateProjectBudgetSummary } from '../services/budgetService.js';

async function resolveProjectQuery(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current.populate('assignedEmployees', 'name email department');
  }
  if (current && typeof current.sort === 'function') {
    current = current.sort({ createdAt: -1 });
  }
  return await current;
}

/**
 * Creates project read routes for assigned employees and admins.
 */
export function createProjectRouter({
  ProjectModel = Project,
  ExpenseModel = Expense,
  requireAuth
}) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const filter =
        req.user.role === 'admin'
          ? {}
          : { assignedEmployees: req.user.id, status: 'active' };

      const projects = await resolveProjectQuery(ProjectModel.find(filter));
      const enriched = await Promise.all(
        projects.map(async (project) => {
          const summary = await calculateProjectBudgetSummary(project, { ExpenseModel });
          const plain = typeof project.toObject === 'function' ? project.toObject() : { ...project };
          return {
            ...plain,
            ...summary
          };
        })
      );

      return res.status(200).json({
        ok: true,
        projects: enriched
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
```

### `server/src/scripts/checkDb.js`

```javascript
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import {
  connectDB,
  getMongoServerErrors,
  getMongoUriDiagnostics,
  sanitizeMongoError
} from '../config/db.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Expense } from '../models/Expense.js';

async function verifyDatabase() {
  const diagnostics = getMongoUriDiagnostics(env.mongodbUri);
  console.log(
    `MongoDB URI diagnostics: exists=${diagnostics.exists}, hostname=${diagnostics.hostname || 'none'}, hasPlaceholder=${diagnostics.hasPlaceholder}`
  );

  try {
    const conn = await connectDB(env.mongodbUri);
    await conn.connection.db.admin().ping();
    console.log(`OK: Connected to MongoDB Atlas (${conn.connection.host}/${conn.connection.name})`);
    console.log(`Registered models: ${[User.modelName, Project.modelName, Expense.modelName].join(', ')}`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error(`ERROR: MongoDB check failed — ${sanitizeMongoError(err)}`);
    for (const serverError of getMongoServerErrors(err)) {
      console.error(
        `MongoDB node error (${serverError.host}, ${serverError.code || serverError.name}): ${serverError.message}`
      );
    }
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

verifyDatabase();
```

### `server/src/scripts/seedAdmin.js`

```javascript
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { hashPassword, isValidEmail, normalizeEmail } from '../utils/auth.js';

/**
 * Seeds or updates an admin account using environment variables only.
 * Never hardcodes passwords or creates employee accounts.
 */
export async function seedAdminFromEnv(sourceEnv = process.env, UserModel = User) {
  const email = normalizeEmail(sourceEnv.ADMIN_EMAIL);
  const password = typeof sourceEnv.ADMIN_PASSWORD === 'string' ? sourceEnv.ADMIN_PASSWORD : '';
  const name =
    typeof sourceEnv.ADMIN_NAME === 'string' && sourceEnv.ADMIN_NAME.trim()
      ? sourceEnv.ADMIN_NAME.trim()
      : 'SpendFlow Admin';
  const department =
    typeof sourceEnv.ADMIN_DEPARTMENT === 'string' && sourceEnv.ADMIN_DEPARTMENT.trim()
      ? sourceEnv.ADMIN_DEPARTMENT.trim()
      : 'Management';

  if (!email || !isValidEmail(email)) {
    throw new Error('ADMIN_EMAIL environment variable is required and must be a valid email');
  }
  if (!password || password.length < 8) {
    throw new Error('ADMIN_PASSWORD environment variable is required and must be at least 8 characters');
  }

  const passwordHash = await hashPassword(password);
  const existing = await UserModel.findOne({ email });

  if (existing) {
    existing.name = name;
    existing.passwordHash = passwordHash;
    existing.role = 'admin';
    existing.department = department;
    existing.isActive = true;
    await existing.save();
    return { action: 'updated', email };
  }

  await UserModel.create({
    name,
    email,
    passwordHash,
    role: 'admin',
    department,
    isActive: true
  });
  return { action: 'created', email };
}

async function runSeed() {
  try {
    await connectDB(env.mongodbUri);
    const result = await seedAdminFromEnv(process.env, User);
    console.log(`OK: Admin account ${result.action} (${result.email})`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error(`ERROR: Admin seed failed — ${err.message}`);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isDirectExecution) {
  runSeed();
}
```

### `server/src/serverless.js`

```javascript
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDB, sanitizeMongoError, setLastDbError } from './config/db.js';
import { createApp } from './app.js';

let cachedApp = null;

function getApp() {
  if (!cachedApp) {
    cachedApp = createApp({ clientUrl: env.clientUrl });
  }
  return cachedApp;
}

/**
 * Serverless request handler for Vercel /api/* invocations.
 * Never calls app.listen(); reuses the cached Mongoose connection and Express app.
 */
export default async function handler(req, res) {
  if (env.mongodbUri && mongoose.connection.readyState !== 1) {
    try {
      await connectDB(env.mongodbUri);
    } catch (err) {
      setLastDbError(sanitizeMongoError(err));
      console.error(`Vercel API MongoDB connection failed: ${sanitizeMongoError(err)}`);
    }
  }

  const app = getApp();
  return app(req, res);
}
```

### `server/src/services/audioStorage.js`

```javascript
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deleteBlob,
  getBlobBuffer,
  isBlobStorageConfigured,
  isBlobUrl,
  putBlob
} from './blobStorage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const TEMP_AUDIO_DIR =
  process.env.VERCEL === '1'
    ? path.join(os.tmpdir(), 'spendflow-temp-audio')
    : path.resolve(__dirname, '../../uploads/temp');

const MIME_TO_EXT = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/wave': '.wav',
  'audio/x-wav': '.wav',
  'audio/mp4': '.m4a',
  'audio/m4a': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/webm': '.webm',
  'video/webm': '.webm',
  'audio/ogg': '.ogg'
};

const EXT_TO_CANONICAL_MIME = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg'
};

export function normalizeAudioMimeType(rawMime, originalName = '') {
  const baseMime = typeof rawMime === 'string' ? rawMime.split(';')[0].trim().toLowerCase() : '';
  if (MIME_TO_EXT[baseMime]) {
    if (baseMime === 'video/webm') {
      return 'audio/webm';
    }
    if (baseMime === 'audio/mp3') {
      return 'audio/mpeg';
    }
    if (baseMime === 'audio/x-wav' || baseMime === 'audio/wave') {
      return 'audio/wav';
    }
    if (baseMime === 'audio/x-m4a' || baseMime === 'audio/m4a') {
      return 'audio/mp4';
    }
    return baseMime;
  }

  const ext = path.extname(originalName || '').toLowerCase();
  return EXT_TO_CANONICAL_MIME[ext] || '';
}

export function isSupportedAudioFile(rawMime, originalName = '') {
  const baseMime = typeof rawMime === 'string' ? rawMime.split(';')[0].trim().toLowerCase() : '';
  const ext = path.extname(originalName || '').toLowerCase();
  if (MIME_TO_EXT[baseMime]) {
    return true;
  }
  if (baseMime === 'application/octet-stream' && EXT_TO_CANONICAL_MIME[ext]) {
    return true;
  }
  return false;
}

export function resolveSafeExtension(rawMime, originalName = '') {
  const baseMime = typeof rawMime === 'string' ? rawMime.split(';')[0].trim().toLowerCase() : '';
  if (MIME_TO_EXT[baseMime]) {
    return MIME_TO_EXT[baseMime];
  }
  const ext = path.extname(originalName || '').toLowerCase();
  return EXT_TO_CANONICAL_MIME[ext] ? ext : '.bin';
}

export function buildSafeAudioFilename(rawMime, originalName = '') {
  const ext = resolveSafeExtension(rawMime, originalName);
  return `audio-${Date.now()}-${crypto.randomUUID()}${ext}`;
}

export function ensureTempAudioDir(dir = TEMP_AUDIO_DIR) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function sanitizeOriginalFilename(originalName = '') {
  const base = path.basename(String(originalName || 'recording'));
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'recording';
}

/**
 * Stores an uploaded audio buffer temporarily (Vercel Blob when configured, otherwise local temp dir).
 */
export async function saveTempAudioBuffer({
  buffer,
  mimeType,
  originalName,
  uploadDir,
  blobClient
}) {
  const safeName = buildSafeAudioFilename(mimeType, originalName);
  if (!uploadDir && (blobClient || isBlobStorageConfigured())) {
    const result = await putBlob(`temp-audio/${safeName}`, buffer, {
      contentType: mimeType || 'application/octet-stream',
      blobClient
    });
    return result.url;
  }

  const targetDir = ensureTempAudioDir(uploadDir || TEMP_AUDIO_DIR);
  const fullPath = path.join(targetDir, safeName);
  await fs.promises.writeFile(fullPath, buffer);
  return fullPath;
}

/**
 * Reads a temporary audio file from either Vercel Blob or local disk.
 */
export async function readTempAudioBuffer(filePathOrUrl, { blobClient } = {}) {
  if (!filePathOrUrl || typeof filePathOrUrl !== 'string') {
    throw new Error('Temporary audio file is missing on the server');
  }
  if (isBlobUrl(filePathOrUrl)) {
    const { buffer } = await getBlobBuffer(filePathOrUrl, { blobClient });
    return buffer;
  }
  if (!fs.existsSync(filePathOrUrl)) {
    throw new Error('Temporary audio file is missing on the server');
  }
  return fs.promises.readFile(filePathOrUrl);
}

/**
 * Deletes a temporary audio file (local disk or Vercel Blob) and reports true ONLY when deletion succeeds.
 * @param {string} filePath
 */
export async function deleteTempAudioFile(filePath, { blobClient } = {}) {
  if (!filePath || typeof filePath !== 'string') {
    return { deleted: false, deletedAt: null, error: 'No temporary file path recorded' };
  }
  try {
    if (isBlobUrl(filePath)) {
      await deleteBlob(filePath, { blobClient });
      return { deleted: true, deletedAt: new Date(), error: '' };
    }
    await fs.promises.unlink(filePath);
    return { deleted: true, deletedAt: new Date(), error: '' };
  } catch (err) {
    return {
      deleted: false,
      deletedAt: null,
      error: err.message || 'Failed to delete temporary audio file'
    };
  }
}

/**
 * Cleans up abandoned temporary audio files older than maxAgeMs on local disk.
 */
export async function cleanupAbandonedTempAudio(maxAgeMs = 24 * 60 * 60 * 1000, dir = TEMP_AUDIO_DIR) {
  ensureTempAudioDir(dir);
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  const now = Date.now();
  const removed = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const fullPath = path.join(dir, entry.name);
    try {
      const stat = await fs.promises.stat(fullPath);
      if (now - stat.mtimeMs > maxAgeMs) {
        await fs.promises.unlink(fullPath);
        removed.push(entry.name);
      }
    } catch (_err) {
      // Ignore concurrent cleanup failures on individual files
    }
  }
  return removed;
}
```

### `server/src/services/blobStorage.js`

```javascript
import * as vercelBlob from '@vercel/blob';

function getBlobToken() {
  return (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
}

export function isBlobStorageConfigured() {
  return Boolean(getBlobToken());
}

export function isBlobUrl(value) {
  return typeof value === 'string' && /^https:\/\/.+\.blob\.vercel-storage\.com\//i.test(value);
}

function getPreferredAccess() {
  const configured = (process.env.BLOB_ACCESS || '').trim().toLowerCase();
  return configured === 'public' ? 'public' : 'private';
}

function isAccessMismatchError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.name === 'BlobAccessError' ||
    msg.includes('private access') ||
    msg.includes('public access') ||
    msg.includes('public store') ||
    msg.includes('private store')
  );
}

/**
 * Uploads a buffer to Vercel Blob, preferring private access and falling back
 * to public access only if the configured Blob store enforces public mode.
 */
export async function putBlob(pathname, buffer, { contentType, blobClient = vercelBlob } = {}) {
  const token = getBlobToken();
  const preferredAccess = getPreferredAccess();
  const fallbackAccess = preferredAccess === 'private' ? 'public' : 'private';

  try {
    return await blobClient.put(pathname, buffer, {
      access: preferredAccess,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
      token: token || undefined
    });
  } catch (err) {
    if (!isAccessMismatchError(err)) {
      throw err;
    }
    return blobClient.put(pathname, buffer, {
      access: fallbackAccess,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
      token: token || undefined
    });
  }
}

/**
 * Fetches a Vercel Blob object into a Node Buffer.
 */
export async function getBlobBuffer(urlOrPathname, { blobClient = vercelBlob } = {}) {
  const token = getBlobToken();
  const inferredAccess = isBlobUrl(urlOrPathname)
    ? urlOrPathname.includes('.public.blob.vercel-storage.com')
      ? 'public'
      : 'private'
    : getPreferredAccess();
  const fallbackAccess = inferredAccess === 'private' ? 'public' : 'private';

  let result;
  try {
    result = await blobClient.get(urlOrPathname, {
      access: inferredAccess,
      useCache: false,
      token: token || undefined
    });
  } catch (err) {
    if (!isAccessMismatchError(err)) {
      throw err;
    }
    result = await blobClient.get(urlOrPathname, {
      access: fallbackAccess,
      useCache: false,
      token: token || undefined
    });
  }

  if (!result || !result.stream) {
    const notFound = new Error('Blob object not found');
    notFound.code = 'ENOENT';
    throw notFound;
  }

  const arrayBuffer = await new Response(result.stream).arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: result.blob?.contentType || 'application/octet-stream',
    size: result.blob?.size || arrayBuffer.byteLength
  };
}

/**
 * Deletes a Vercel Blob object by URL or pathname, ignoring missing objects.
 */
export async function deleteBlob(urlOrPathname, { blobClient = vercelBlob } = {}) {
  if (!urlOrPathname) return;
  const token = getBlobToken();
  try {
    await blobClient.del(urlOrPathname, { token: token || undefined });
  } catch (err) {
    if (err?.name === 'BlobNotFoundError' || err?.status === 404) {
      return;
    }
    throw err;
  }
}
```

### `server/src/services/budgetService.js`

```javascript
import mongoose from 'mongoose';
import { Expense } from '../models/Expense.js';
import { Project } from '../models/Project.js';

/**
 * Computes authoritative project financial totals using MongoDB aggregation
 * over non-deleted expense records. Rejected expenses never reduce remaining budget.
 */
export async function calculateProjectBudgetSummary(
  project,
  { ExpenseModel = Expense, session = null } = {}
) {
  const projectId = project._id || project.id;
  const budget = Number(project.budget) || 0;

  let rows = [];
  if (typeof ExpenseModel.aggregate === 'function') {
    const matchId = mongoose.Types.ObjectId.isValid(String(projectId))
      ? new mongoose.Types.ObjectId(String(projectId))
      : projectId;
    let agg = ExpenseModel.aggregate([
      {
        $match: {
          projectId: matchId,
          isDeleted: false
        }
      },
      {
        $group: {
          _id: '$status',
          total: { $sum: '$amount' }
        }
      }
    ]);
    if (session && agg && typeof agg.session === 'function') {
      agg = agg.session(session);
    }
    rows = await agg;
  } else {
    const all = await ExpenseModel.find({ projectId: String(projectId), isDeleted: false });
    const sums = { approved: 0, pending: 0, rejected: 0 };
    for (const item of all) {
      if (sums[item.status] !== undefined) {
        sums[item.status] += Number(item.amount) || 0;
      }
    }
    rows = Object.entries(sums).map(([_id, total]) => ({ _id, total }));
  }

  const byStatus = { approved: 0, pending: 0, rejected: 0 };
  for (const row of rows) {
    if (row && byStatus[row._id] !== undefined) {
      byStatus[row._id] = Math.round((Number(row.total) || 0) * 100) / 100;
    }
  }

  const approvedSpent = byStatus.approved;
  const pendingReserved = byStatus.pending;
  const rejectedAmount = byStatus.rejected;
  const remainingBudget = Math.round((budget - approvedSpent) * 100) / 100;
  const availableBudgetAfterPending = Math.round((budget - approvedSpent - pendingReserved) * 100) / 100;

  return {
    projectId: String(projectId),
    budget,
    approvedSpent,
    pendingReserved,
    rejectedAmount,
    remainingBudget,
    availableBudgetAfterPending
  };
}

/**
 * Recalculates and persists project budget metrics atomically from Expense records.
 */
export async function recalculateProjectBudget(
  projectId,
  { ProjectModel = Project, ExpenseModel = Expense, session = null } = {}
) {
  const query = ProjectModel.findById(projectId);
  const project = session && query && typeof query.session === 'function' ? await query.session(session) : await query;
  if (!project) {
    return null;
  }

  const summary = await calculateProjectBudgetSummary(project, { ExpenseModel, session });

  if (typeof ProjectModel.findByIdAndUpdate === 'function') {
    await ProjectModel.findByIdAndUpdate(
      projectId,
      {
        $set: {
          approvedSpent: summary.approvedSpent,
          pendingReserved: summary.pendingReserved,
          rejectedAmount: summary.rejectedAmount,
          remainingBudget: summary.remainingBudget,
          availableBudgetAfterPending: summary.availableBudgetAfterPending
        }
      },
      session ? { session, new: true } : { new: true }
    );
  } else {
    project.approvedSpent = summary.approvedSpent;
    project.pendingReserved = summary.pendingReserved;
    project.rejectedAmount = summary.rejectedAmount;
    project.remainingBudget = summary.remainingBudget;
    project.availableBudgetAfterPending = summary.availableBudgetAfterPending;
    if (typeof project.save === 'function') {
      await project.save();
    }
  }

  return summary;
}
```

### `server/src/services/geminiExpenseService.js`

````javascript
import fs from 'node:fs';
import { GoogleGenAI, Type } from '@google/genai';
import { readTempAudioBuffer } from './audioStorage.js';

const EXPENSE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description: 'Accurate verbatim or cleaned transcription of the spoken Tamil, Tanglish, or English audio.'
    },
    detectedLanguages: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    },
    expenses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          amount: { type: Type.NUMBER },
          currency: { type: Type.STRING },
          description: { type: Type.STRING },
          expenseDate: {
            type: Type.STRING,
            description: 'ISO date YYYY-MM-DD; default to provided reference date if speech says today/innaiku or omits date.'
          },
          uncertain: { type: Type.BOOLEAN },
          uncertaintyReason: { type: Type.STRING }
        },
        required: ['category', 'amount', 'currency', 'description', 'expenseDate']
      }
    },
    uncertainFlags: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    }
  },
  required: ['transcript', 'expenses']
};

const PROOF_VERIFICATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    amountVisible: {
      type: Type.BOOLEAN,
      description: 'True only if a clear paid/transaction total amount is readable on the payment proof.'
    },
    detectedAmount: {
      type: Type.NUMBER,
      description: 'Exact numeric paid amount shown on the receipt/GPay screenshot (0 if not visible).'
    },
    currency: {
      type: Type.STRING,
      description: '3-letter currency code such as INR or USD.'
    },
    paymentApp: {
      type: Type.STRING,
      description: 'Detected payment app or document type (e.g., GPay, PhonePe, Paytm, Bank Transfer, Invoice).'
    },
    notes: {
      type: Type.STRING,
      description: 'Short note describing where the amount was read from or why it could not be read.'
    }
  },
  required: ['amountVisible', 'detectedAmount', 'currency']
};

function parseJsonResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Gemini returned an empty response');
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_err) {
    throw new Error('AI returned malformed JSON that could not be parsed');
  }
}

function normalizeDateString(rawDate, fallbackDate) {
  if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawDate.trim())) {
    const parsed = new Date(rawDate.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date(fallbackDate);
}

/**
 * Strictly validates AI-extracted JSON and strips any unexpected or unsafe fields.
 * Never trusts MongoDB IDs, employeeId, projectId, status, or totals from AI output.
 */
export function validateExtractedExpensesPayload(payload, referenceDate = new Date()) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('AI extraction output must be a JSON object');
  }

  const transcript = typeof payload.transcript === 'string' ? payload.transcript.trim() : '';
  if (!transcript) {
    throw new Error('Transcription failed: empty transcript returned by AI');
  }

  if (!Array.isArray(payload.expenses) || payload.expenses.length === 0) {
    throw new Error('No expense items could be extracted from the audio');
  }

  const defaultDateIso = new Date(referenceDate).toISOString().slice(0, 10);
  const validatedExpenses = payload.expenses.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Invalid expense item at index ${index}`);
    }

    const category = typeof item.category === 'string' ? item.category.trim() : '';
    const description = typeof item.description === 'string' ? item.description.trim() : '';
    const amount = Number(item.amount);
    const currencyRaw = typeof item.currency === 'string' && item.currency.trim() ? item.currency.trim() : 'INR';
    const currency = /^[A-Za-z]{3}$/.test(currencyRaw) ? currencyRaw.toUpperCase() : 'INR';

    if (!category) {
      throw new Error(`Expense item ${index + 1} is missing a category`);
    }
    if (!description) {
      throw new Error(`Expense item ${index + 1} is missing a description`);
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Expense item ${index + 1} (${description}) has a missing or invalid amount`);
    }

    const uncertain = Boolean(item.uncertain);
    const uncertaintyReason =
      uncertain && typeof item.uncertaintyReason === 'string' ? item.uncertaintyReason.trim() : '';

    return {
      category: category.slice(0, 60),
      amount: Math.round(amount * 100) / 100,
      currency,
      description: description.slice(0, 200),
      expenseDate: normalizeDateString(item.expenseDate, defaultDateIso),
      uncertain,
      uncertaintyReason: uncertaintyReason.slice(0, 200)
    };
  });

  const detectedLanguages = Array.isArray(payload.detectedLanguages)
    ? payload.detectedLanguages.filter((l) => typeof l === 'string' && l.trim()).map((l) => l.trim())
    : [];

  const uncertainFlags = Array.isArray(payload.uncertainFlags)
    ? payload.uncertainFlags.filter((f) => typeof f === 'string' && f.trim()).map((f) => f.trim())
    : [];

  const computedTotal = validatedExpenses.reduce((sum, item) => sum + item.amount, 0);

  return {
    transcript,
    detectedLanguages,
    expenses: validatedExpenses,
    totalAmount: Math.round(computedTotal * 100) / 100,
    uncertainFlags
  };
}

function isTimeoutError(err) {
  if (!err) return false;
  if (err.name === 'AbortError' || err.isTimeout) return true;
  const msg = String(err.message || '').toLowerCase();
  const code = String(err.code || err.cause?.code || '').toUpperCase();
  return (
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('timed out') ||
    ['ETIMEDOUT', 'ESOCKETTIMEDOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'ABORT_ERR'].includes(code)
  );
}

function isRetryableGeminiError(err) {
  if (isTimeoutError(err)) return true;
  const status = Number(err?.status || err?.statusCode || err?.cause?.status);
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  const code = String(err?.code || err?.cause?.code || '').toUpperCase();
  return ['ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND'].includes(code);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Builds the Gemini multimodal audio transcription and structured extraction service.
 * @param {{
 *   apiKey?: string,
 *   model?: string,
 *   timeoutMs?: number,
 *   maxRetries?: number,
 *   retryDelayMs?: number,
 *   aiClient?: object
 * }} [options]
 */
export function createGeminiExpenseService(options = {}) {
  const model = options.model || 'gemini-2.5-flash';
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 60000;
  const maxRetries =
    options.maxRetries !== undefined && Number(options.maxRetries) >= 0
      ? Number(options.maxRetries)
      : 2;
  const retryDelayMs =
    options.retryDelayMs !== undefined && Number(options.retryDelayMs) >= 0
      ? Number(options.retryDelayMs)
      : 1000;

  function getClient() {
    if (options.aiClient) {
      return options.aiClient;
    }
    const apiKey = options.apiKey;
    if (!apiKey || apiKey === 'your_google_gemini_api_key') {
      throw new Error('GEMINI_API_KEY is not configured on the server');
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: timeoutMs
      }
    });
  }

  async function invokeWithTimeout(client, requestPayload) {
    const controller = new AbortController();
    let timer = null;
    const timeoutPromise = new Promise((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        const timeoutErr = new Error(
          `Upstream Gemini API timeout after ${Math.round(timeoutMs / 1000)}s`
        );
        timeoutErr.isTimeout = true;
        timeoutErr.statusCode = 504;
        reject(timeoutErr);
      }, timeoutMs);
    });

    try {
      const apiPromise = client.models.generateContent({
        ...requestPayload,
        config: {
          ...requestPayload.config,
          abortSignal: controller.signal,
          httpOptions: {
            timeout: timeoutMs
          }
        }
      });
      return await Promise.race([apiPromise, timeoutPromise]);
    } catch (err) {
      if (isTimeoutError(err) && !err.isTimeout) {
        const normalized = new Error(
          `Upstream Gemini API timeout after ${Math.round(timeoutMs / 1000)}s`
        );
        normalized.isTimeout = true;
        normalized.statusCode = 504;
        throw normalized;
      }
      throw err;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async function processAudioFile({
    filePath,
    buffer,
    mimeType,
    projectName = '',
    referenceDate = new Date()
  }) {
    let audioBuffer = buffer;
    if (!audioBuffer) {
      audioBuffer = await readTempAudioBuffer(filePath);
    }
    if (!audioBuffer.length) {
      throw new Error('Audio recording is empty');
    }

    const todayIso = new Date(referenceDate).toISOString().slice(0, 10);
    const prompt = [
      'You are an accurate multilingual expense transcription and extraction assistant.',
      'Listen carefully to the employee audio, which may be in Tamil, Tanglish (Tamil written in Latin script), English, or mixed-language speech.',
      `Reference date for relative words like "today", "innaiku", "yesterday", "nethu": ${todayIso}.`,
      projectName ? `Context project name: "${projectName}".` : '',
      'Tasks:',
      '1. Transcribe the spoken audio accurately in "transcript".',
      '2. Extract every distinct expense item mentioned into "expenses". Do not merge multiple separate expenses into one item.',
      '3. Normalize "category" into concise business categories (e.g., Travel, Materials, Food, Lodging, Utilities, Equipment, Other).',
      '4. Preserve exact numeric "amount" values and "currency" (default to "INR" when rupees/rs/₹ are spoken or implied).',
      '5. Write a clear, concise "description" for each expense.',
      '6. If any amount, category, or detail is unclear or mumbled in the audio, set "uncertain": true and explain why in "uncertaintyReason" (and add a note to "uncertainFlags") instead of guessing.',
      '7. Output ONLY valid JSON matching the requested schema.'
    ]
      .filter(Boolean)
      .join('\n');

    const client = getClient();
    const requestPayload = {
      model,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: audioBuffer.toString('base64')
              }
            }
          ]
        }
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: EXPENSE_RESPONSE_SCHEMA
      }
    };

    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await invokeWithTimeout(client, requestPayload);
        const rawText = typeof response?.text === 'string' ? response.text : '';
        const parsed = parseJsonResponse(rawText);
        return validateExtractedExpensesPayload(parsed, referenceDate);
      } catch (err) {
        lastError = err;
        const canRetry = attempt < maxRetries && isRetryableGeminiError(err);
        if (!canRetry) {
          throw err;
        }
        if (retryDelayMs > 0) {
          await sleep(retryDelayMs * (attempt + 1));
        }
      }
    }

    throw lastError;
  }

  async function verifyPaymentProofAmount({
    filePath,
    buffer,
    mimeType,
    expectedAmount,
    expectedCurrency = 'INR'
  }) {
    let proofBuffer = buffer;
    if (!proofBuffer) {
      if (!filePath || !fs.existsSync(filePath)) {
        throw new Error('Uploaded payment proof file is missing on the server');
      }
      proofBuffer = await fs.promises.readFile(filePath);
    }
    if (!proofBuffer.length) {
      throw new Error('Uploaded payment proof file is empty');
    }

    const expectedRounded = Math.round(Number(expectedAmount) * 100) / 100;
    const prompt = [
      'You are a strict financial payment proof verification assistant.',
      'Inspect this payment proof image or PDF (such as a Google Pay / GPay screenshot, PhonePe, Paytm, UPI receipt, bank transfer confirmation, or invoice).',
      'Tasks:',
      '1. Find the exact total paid / transaction amount shown on the proof.',
      '2. Set "amountVisible": true and "detectedAmount" to the exact numeric value if a clear payment amount is visible; otherwise set "amountVisible": false and "detectedAmount": 0.',
      '3. Set "currency" to the 3-letter currency code (default "INR" if ₹ / Rs / INR is shown or implied).',
      '4. Set "paymentApp" (for example "GPay", "UPI", "Bank Transfer", or "Receipt") and a brief "notes" string.',
      '5. Never guess or fabricate an amount if it is unreadable or absent.',
      '6. Output ONLY valid JSON matching the requested schema.'
    ].join('\n');

    const client = getClient();
    const requestPayload = {
      model,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: proofBuffer.toString('base64')
              }
            }
          ]
        }
      ],
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: PROOF_VERIFICATION_SCHEMA
      }
    };

    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await invokeWithTimeout(client, requestPayload);
        const rawText = typeof response?.text === 'string' ? response.text : '';
        const parsed = parseJsonResponse(rawText);

        const rawAmount = Number(parsed?.detectedAmount);
        const detectedRounded = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount * 100) / 100 : null;
        const amountVisible = Boolean(parsed?.amountVisible) && detectedRounded !== null;
        const currencyRaw =
          typeof parsed?.currency === 'string' && /^[A-Za-z]{3}$/.test(parsed.currency.trim())
            ? parsed.currency.trim().toUpperCase()
            : expectedCurrency.toUpperCase();

        const matches =
          amountVisible &&
          Number.isFinite(expectedRounded) &&
          Math.abs(detectedRounded - expectedRounded) < 0.01;

        return {
          amountVisible,
          detectedAmount: detectedRounded,
          expectedAmount: expectedRounded,
          currency: currencyRaw,
          paymentApp: typeof parsed?.paymentApp === 'string' ? parsed.paymentApp.trim().slice(0, 60) : '',
          notes: typeof parsed?.notes === 'string' ? parsed.notes.trim().slice(0, 200) : '',
          matches
        };
      } catch (err) {
        lastError = err;
        const canRetry = attempt < maxRetries && isRetryableGeminiError(err);
        if (!canRetry) {
          throw err;
        }
        if (retryDelayMs > 0) {
          await sleep(retryDelayMs * (attempt + 1));
        }
      }
    }

    throw lastError;
  }

  return { processAudioFile, verifyPaymentProofAmount, model, timeoutMs, maxRetries };
}
````

### `server/src/services/paymentProofCleanup.js`

```javascript
import { Expense } from '../models/Expense.js';
import { deletePaymentProofFile } from './paymentProofStorage.js';

const CLEARED_PROOF_FIELDS = {
  proofUrl: '',
  proofMimeType: '',
  proofFilename: '',
  proofOriginalName: '',
  proofSize: 0,
  proofUploadedAt: null,
  proofRemovedAt: null,
  proofCleanupPending: false,
  proofCleanupAttempts: 0
};

function safeErrorCode(error) {
  return String(error?.code || error?.name || 'UnknownError').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
}

export async function removeApprovedExpenseProof(
  expense,
  { ExpenseModel = Expense, deleteFile = deletePaymentProofFile, directory, blobClient } = {}
) {
  if (expense?.status !== 'approved' || !expense.proofFilename) return false;

  const filename = expense.proofFilename;
  try {
    if (!expense.proofCleanupPending) {
      const marked = await ExpenseModel.findOneAndUpdate(
        { _id: expense._id, status: 'approved', proofFilename: filename },
        { $set: { proofCleanupPending: true } },
        { new: true }
      );
      if (!marked) return false;
      expense.proofCleanupPending = true;
    }

    await deleteFile(filename, directory, { blobClient });
  } catch (error) {
    try {
      const updated = await ExpenseModel.findOneAndUpdate(
        { _id: expense._id, status: 'approved', proofFilename: filename },
        { $set: { proofCleanupPending: true }, $inc: { proofCleanupAttempts: 1 } },
        { new: true }
      );
      if (updated) Object.assign(expense, updated.toObject ? updated.toObject() : updated);
    } catch (stateError) {
      console.error(
        `Payment proof cleanup retry marker failed for expense ${expense._id} (${safeErrorCode(stateError)}).`
      );
    }
    console.error(
      `Payment proof cleanup failed for approved expense ${expense._id} (${safeErrorCode(error)}); retry remains queued.`
    );
    return false;
  }

  try {
    const removedAt = new Date();
    const cleared = await ExpenseModel.findOneAndUpdate(
      { _id: expense._id, status: 'approved', proofFilename: filename },
      { $set: { ...CLEARED_PROOF_FIELDS, proofRemovedAt: removedAt } },
      { new: true }
    );
    if (!cleared) return false;
    Object.assign(expense, cleared.toObject ? cleared.toObject() : cleared);
    return true;
  } catch (error) {
    console.error(
      `Payment proof metadata cleanup failed for approved expense ${expense._id} (${safeErrorCode(error)}); retry remains queued.`
    );
    return false;
  }
}

export async function retryPendingPaymentProofCleanup({
  ExpenseModel = Expense,
  deleteFile = deletePaymentProofFile,
  directory,
  blobClient
} = {}) {
  const expenses = await ExpenseModel.find({
    status: 'approved',
    proofFilename: { $ne: '' }
  });
  let removed = 0;
  for (const expense of expenses) {
    if (
      await removeApprovedExpenseProof(expense, {
        ExpenseModel,
        deleteFile,
        directory,
        blobClient
      })
    ) {
      removed += 1;
    }
  }
  return removed;
}
```

### `server/src/services/paymentProofStorage.js`

```javascript
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deleteBlob,
  getBlobBuffer,
  isBlobStorageConfigured,
  putBlob
} from './blobStorage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PAYMENT_PROOF_DIR =
  process.env.VERCEL === '1'
    ? path.join(os.tmpdir(), 'spendflow-payment-proofs')
    : path.resolve(__dirname, '../../uploads/payment-proofs');

const ALLOWED_EXTENSIONS = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp']
};

const SAFE_FILENAME_PATTERN =
  /^payment-proof-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:pdf|jpg|jpeg|png|webp)$/i;

export function getPaymentProofExtension(mimeType, originalName = '') {
  const extension = path.extname(originalName).toLowerCase();
  return ALLOWED_EXTENSIONS[mimeType]?.includes(extension) ? extension : '';
}

export function buildPaymentProofFilename(mimeType, originalName) {
  const extension = getPaymentProofExtension(mimeType, originalName);
  if (!extension) {
    throw new Error('Unsupported payment proof file type');
  }
  return `payment-proof-${crypto.randomUUID()}${extension}`;
}

export function ensurePaymentProofDir(directory = PAYMENT_PROOF_DIR) {
  fs.mkdirSync(directory, { recursive: true });
  return directory;
}

export function resolvePaymentProofPath(filename, directory = PAYMENT_PROOF_DIR) {
  if (typeof filename !== 'string' || !SAFE_FILENAME_PATTERN.test(filename)) {
    throw new Error('Invalid payment proof file reference');
  }
  return path.join(directory, filename);
}

export function getPaymentProofBlobPathname(filename) {
  if (typeof filename !== 'string' || !SAFE_FILENAME_PATTERN.test(filename)) {
    throw new Error('Invalid payment proof file reference');
  }
  return `payment-proofs/${filename}`;
}

export function sanitizePaymentProofName(originalName = '') {
  return (
    path
      .basename(String(originalName || 'payment-proof'))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120) || 'payment-proof'
  );
}

export function hasValidPaymentProofBufferSignature(bytes, mimeType) {
  if (!bytes || bytes.length === 0) return false;

  if (mimeType === 'application/pdf') {
    return bytes.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/webp') {
    return bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

export async function hasValidPaymentProofSignature(filePath, mimeType) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    return hasValidPaymentProofBufferSignature(header.subarray(0, bytesRead), mimeType);
  } finally {
    await handle.close();
  }
}

/**
 * Stores a temporary payment proof in Vercel Blob (when configured) or local disk.
 */
export async function savePaymentProofBuffer({
  buffer,
  filename,
  mimeType,
  directory,
  blobClient
}) {
  const safeFilename = filename || buildPaymentProofFilename(mimeType, 'proof');
  if (!directory && (blobClient || isBlobStorageConfigured())) {
    const blobPath = getPaymentProofBlobPathname(safeFilename);
    await putBlob(blobPath, buffer, {
      contentType: mimeType || 'application/octet-stream',
      blobClient
    });
    return { filename: safeFilename, storageType: 'blob' };
  }

  const targetDir = ensurePaymentProofDir(directory || PAYMENT_PROOF_DIR);
  const filePath = resolvePaymentProofPath(safeFilename, targetDir);
  await fs.promises.writeFile(filePath, buffer);
  return { filename: safeFilename, storageType: 'local', filePath };
}

/**
 * Reads a payment proof buffer from Vercel Blob or local disk.
 */
export async function readPaymentProofBuffer({
  filename,
  directory,
  blobClient
}) {
  if (!directory && (blobClient || isBlobStorageConfigured())) {
    const blobPath = getPaymentProofBlobPathname(filename);
    try {
      return await getBlobBuffer(blobPath, { blobClient });
    } catch (error) {
      const localPath = resolvePaymentProofPath(filename, PAYMENT_PROOF_DIR);
      if (fs.existsSync(localPath)) {
        return { buffer: await fs.promises.readFile(localPath), contentType: '' };
      }
      throw error;
    }
  }

  const filePath = resolvePaymentProofPath(filename, directory || PAYMENT_PROOF_DIR);
  return {
    buffer: await fs.promises.readFile(filePath),
    contentType: ''
  };
}

export async function deletePaymentProofFile(
  filename,
  directory = PAYMENT_PROOF_DIR,
  { blobClient, useBlob = !directory && isBlobStorageConfigured() } = {}
) {
  const blobPath = getPaymentProofBlobPathname(filename);
  if (blobClient || useBlob) {
    await deleteBlob(blobPath, { blobClient });
  }

  const filePath = resolvePaymentProofPath(filename, directory || PAYMENT_PROOF_DIR);
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}
```

### `server/src/utils/auth.js`

```javascript
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { validateJwtSecret } from '../config/env.js';

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isValidEmail(email) {
  return EMAIL_REGEX.test(normalizeEmail(email));
}

export async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password, passwordHash) {
  if (!password || !passwordHash) {
    return false;
  }
  return bcrypt.compare(password, passwordHash);
}

export function signAuthToken(user, jwtSecret, expiresIn = '7d') {
  validateJwtSecret(jwtSecret);
  const userId = String(user._id || user.id);
  return jwt.sign(
    {
      sub: userId,
      role: user.role,
      email: user.email
    },
    jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn
    }
  );
}

export function verifyAuthToken(token, jwtSecret) {
  validateJwtSecret(jwtSecret);
  return jwt.verify(token, jwtSecret, {
    algorithms: ['HS256']
  });
}

export function toSafeUser(user) {
  if (!user) {
    return null;
  }
  return {
    id: String(user._id || user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department || 'General',
    isActive: user.isActive !== false,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null
  };
}
```

### `server/tests/auth.test.js`

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { seedAdminFromEnv } from '../src/scripts/seedAdmin.js';

const TEST_JWT_SECRET = 'test_phase2_jwt_secret_at_least_32_chars';

function createInMemoryStore() {
  const users = [];
  const projects = [];
  const expenses = [];

  const UserModel = {
    async findOne(query) {
      return users.find((u) => (!query.email || u.email === query.email)) || null;
    },
    async findById(id) {
      return users.find((u) => String(u._id) === String(id)) || null;
    },
    async find() {
      return [...users];
    },
    async create(doc) {
      const record = {
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date(),
        async save() {
          this.updatedAt = new Date();
          return this;
        }
      };
      users.push(record);
      return record;
    }
  };

  const ProjectModel = {
    async find() {
      return [...projects];
    }
  };

  const ExpenseModel = {
    async find(filter = {}) {
      return expenses.filter((e) => {
        if (filter.isDeleted !== undefined && Boolean(e.isDeleted) !== filter.isDeleted) return false;
        if (filter.employeeId && String(e.employeeId) !== String(filter.employeeId)) return false;
        if (filter.projectId && String(e.projectId) !== String(filter.projectId)) return false;
        return true;
      });
    },
    async findById(id) {
      return expenses.find((e) => String(e._id) === String(id)) || null;
    }
  };

  return { users, projects, expenses, UserModel, ProjectModel, ExpenseModel };
}

function requestApi(server, method, path, { body, token } = {}) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : {}
          });
        });
      }
    );

    req.on('error', reject);
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

test('Employee registration hashes password with bcryptjs and enforces input validation', async () => {
  const store = createInMemoryStore();
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel
  });
  const server = app.listen(0);

  try {
    // Reject admin role escalation on employee registration
    const escalationRes = await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Mallory', email: 'mallory@company.com', password: 'Password123!', role: 'admin' }
    });
    assert.equal(escalationRes.status, 403);

    // Reject weak password
    const weakRes = await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Bob', email: 'bob@company.com', password: 'short' }
    });
    assert.equal(weakRes.status, 400);

    // Valid employee registration
    const regRes = await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Aarav Sharma', email: 'Aarav@Company.com', password: 'StrongPassword123!' }
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.ok, true);
    assert.ok(regRes.body.token);
    assert.equal(regRes.body.user.email, 'aarav@company.com');
    assert.equal(regRes.body.user.role, 'employee');
    assert.equal(regRes.body.user.passwordHash, undefined);

    // Verify stored passwordHash is bcrypt-hashed and not plaintext
    assert.equal(store.users.length, 1);
    assert.notEqual(store.users[0].passwordHash, 'StrongPassword123!');
    assert.equal(await bcrypt.compare('StrongPassword123!', store.users[0].passwordHash), true);

    // Duplicate email rejected
    const dupRes = await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Aarav Again', email: 'aarav@company.com', password: 'StrongPassword123!' }
    });
    assert.equal(dupRes.status, 409);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Employee and Admin login validate passwords, roles, and do not auto-create accounts', async () => {
  const store = createInMemoryStore();
  await seedAdminFromEnv(
    {
      ADMIN_NAME: 'Primary Admin',
      ADMIN_EMAIL: 'admin@spendflow.io',
      ADMIN_PASSWORD: 'AdminSecretPassword99!'
    },
    store.UserModel
  );

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel
  });
  const server = app.listen(0);

  try {
    // Register employee
    await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Priya Nair', email: 'priya@company.com', password: 'EmployeePass123!' }
    });

    // Non-existent employee login must fail and must NOT auto-create user
    const unknownEmployee = await requestApi(server, 'POST', '/api/auth/employee/login', {
      body: { email: 'ghost@company.com', password: 'EmployeePass123!' }
    });
    assert.equal(unknownEmployee.status, 401);
    assert.equal(store.users.length, 2);

    // Incorrect password handling
    const badEmployeePass = await requestApi(server, 'POST', '/api/auth/employee/login', {
      body: { email: 'priya@company.com', password: 'WrongPassword!' }
    });
    assert.equal(badEmployeePass.status, 401);

    // Valid employee login
    const okEmployee = await requestApi(server, 'POST', '/api/auth/employee/login', {
      body: { email: 'priya@company.com', password: 'EmployeePass123!' }
    });
    assert.equal(okEmployee.status, 200);
    assert.equal(okEmployee.body.user.role, 'employee');
    assert.ok(okEmployee.body.token);

    // Employee attempting admin login is rejected
    const employeeOnAdmin = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'priya@company.com', password: 'EmployeePass123!' }
    });
    assert.equal(employeeOnAdmin.status, 403);

    // Incorrect admin password
    const badAdminPass = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'WrongAdminPassword!' }
    });
    assert.equal(badAdminPass.status, 401);

    // Admin attempting employee login is rejected
    const adminOnEmployee = await requestApi(server, 'POST', '/api/auth/employee/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminSecretPassword99!' }
    });
    assert.equal(adminOnEmployee.status, 403);

    // Valid admin login
    const okAdmin = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminSecretPassword99!' }
    });
    assert.equal(okAdmin.status, 200);
    assert.equal(okAdmin.body.user.role, 'admin');
    assert.ok(okAdmin.body.token);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Authentication routes return 503 immediately when the database is disconnected', async () => {
  let queries = 0;
  const UserModel = {
    db: { readyState: 0 },
    async findOne() {
      queries += 1;
      throw new Error('Should not query a disconnected database');
    }
  };
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    UserModel
  });
  const server = app.listen(0);

  try {
    const response = await requestApi(server, 'POST', '/api/auth/employee/login', {
      body: { email: 'employee@company.com', password: 'Password123!' }
    });

    assert.equal(response.status, 503);
    assert.equal(response.body.ok, false);
    assert.match(response.body.error, /Database is unavailable/);
    assert.equal(queries, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Authentication waits for a connecting database before querying users', async () => {
  const connection = new EventEmitter();
  connection.readyState = 2;
  const UserModel = {
    db: connection,
    async findOne() {
      return null;
    }
  };
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    UserModel
  });
  const server = app.listen(0);

  try {
    const pendingResponse = requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@company.com', password: 'Password123!' }
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    connection.readyState = 1;
    connection.emit('connected');

    const response = await pendingResponse;
    assert.equal(response.status, 401);
    assert.equal(response.body.error, 'Invalid email or password');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Role-based route protection and strict employee expense isolation', async () => {
  const store = createInMemoryStore();
  await seedAdminFromEnv(
    {
      ADMIN_EMAIL: 'admin@spendflow.io',
      ADMIN_PASSWORD: 'AdminSecretPassword99!'
    },
    store.UserModel
  );

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel
  });
  const server = app.listen(0);

  try {
    const emp1Res = await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Employee One', email: 'emp1@company.com', password: 'Password123!' }
    });
    const emp2Res = await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Employee Two', email: 'emp2@company.com', password: 'Password123!' }
    });
    const adminRes = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminSecretPassword99!' }
    });

    const emp1Token = emp1Res.body.token;
    const emp2Token = emp2Res.body.token;
    const adminToken = adminRes.body.token;

    const projectId = new mongoose.Types.ObjectId();
    store.projects.push({
      _id: projectId,
      name: 'Office Expansion',
      code: 'OFF-01',
      budget: 50000,
      status: 'active'
    });

    const emp1ExpenseId = new mongoose.Types.ObjectId();
    const emp2ExpenseId = new mongoose.Types.ObjectId();
    store.expenses.push(
      {
        _id: emp1ExpenseId,
        employeeId: emp1Res.body.user.id,
        projectId,
        name: 'Cab to client site',
        amount: 450,
        isDeleted: false
      },
      {
        _id: emp2ExpenseId,
        employeeId: emp2Res.body.user.id,
        projectId,
        name: 'Team lunch',
        amount: 1200,
        isDeleted: false
      }
    );

    // Unauthenticated requests are blocked (401)
    assert.equal((await requestApi(server, 'GET', '/api/auth/me')).status, 401);
    assert.equal((await requestApi(server, 'GET', '/api/expenses')).status, 401);
    assert.equal((await requestApi(server, 'GET', '/api/admin/expenses')).status, 401);
    assert.equal((await requestApi(server, 'GET', '/api/admin/dashboard')).status, 401);
    assert.equal(
      (await requestApi(server, 'GET', '/api/admin/expenses', { token: 'invalid.jwt.token' })).status,
      401
    );

    // Employee blocked from all admin routes (403)
    assert.equal((await requestApi(server, 'GET', '/api/admin/expenses', { token: emp1Token })).status, 403);
    assert.equal((await requestApi(server, 'GET', '/api/admin/projects', { token: emp1Token })).status, 403);
    assert.equal((await requestApi(server, 'GET', '/api/admin/users', { token: emp1Token })).status, 403);
    assert.equal((await requestApi(server, 'GET', '/api/admin/dashboard', { token: emp1Token })).status, 403);

    // Employee 1 sees only their own expenses even if attempting employeeId query override
    const emp1List = await requestApi(
      server,
      'GET',
      `/api/expenses?employeeId=${emp2Res.body.user.id}`,
      { token: emp1Token }
    );
    assert.equal(emp1List.status, 200);
    assert.equal(emp1List.body.expenses.length, 1);
    assert.equal(String(emp1List.body.expenses[0]._id), String(emp1ExpenseId));

    // Employee 1 cannot access Employee 2's expense by ID (403)
    const emp1CrossAccess = await requestApi(server, 'GET', `/api/expenses/${emp2ExpenseId}`, {
      token: emp1Token
    });
    assert.equal(emp1CrossAccess.status, 403);

    // Employee 2 can access their own expense by ID (200)
    const emp2OwnAccess = await requestApi(server, 'GET', `/api/expenses/${emp2ExpenseId}`, {
      token: emp2Token
    });
    assert.equal(emp2OwnAccess.status, 200);
    assert.equal(emp2OwnAccess.body.expense.name, 'Team lunch');

    // Admin can access all employee and project expense records
    const adminExpenses = await requestApi(server, 'GET', '/api/admin/expenses', { token: adminToken });
    assert.equal(adminExpenses.status, 200);
    assert.equal(adminExpenses.body.expenses.length, 2);

    const adminDashboard = await requestApi(server, 'GET', '/api/admin/dashboard', { token: adminToken });
    assert.equal(adminDashboard.status, 200);
    assert.equal(adminDashboard.body.summary.employeesCount, 2);
    assert.equal(adminDashboard.body.summary.projectsCount, 1);
    assert.equal(adminDashboard.body.summary.expensesCount, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('seedAdminFromEnv requires env credentials and never hardcodes passwords', async () => {
  const store = createInMemoryStore();
  await assert.rejects(() => seedAdminFromEnv({}, store.UserModel), /ADMIN_EMAIL/);
  await assert.rejects(
    () => seedAdminFromEnv({ ADMIN_EMAIL: 'admin@spendflow.io' }, store.UserModel),
    /ADMIN_PASSWORD/
  );
  assert.equal(store.users.length, 0);
});

test('Admin and employee login recover across MongoDB disconnection and reconnection without mislabeling errors', async () => {
  const store = createInMemoryStore();
  await seedAdminFromEnv(
    {
      ADMIN_NAME: 'Primary Admin',
      ADMIN_EMAIL: 'admin@spendflow.io',
      ADMIN_PASSWORD: 'AdminSecretPassword99!'
    },
    store.UserModel
  );

  const connection = new EventEmitter();
  connection.readyState = 1;
  store.UserModel.db = connection;

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel
  });
  const server = app.listen(0);

  try {
    // Register an employee while connected
    const regRes = await requestApi(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Meera', email: 'meera@company.com', password: 'EmployeePassword123!' }
    });
    assert.equal(regRes.status, 201);

    // 1. Initial admin login succeeds
    const initialAdmin = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminSecretPassword99!' }
    });
    assert.equal(initialAdmin.status, 200);
    const adminToken = initialAdmin.body.token;

    // 2. Simulate temporary MongoDB disconnection
    connection.readyState = 0;
    connection.emit('disconnected');

    const dbDownAdmin = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminSecretPassword99!' }
    });
    assert.equal(dbDownAdmin.status, 503);
    assert.equal(dbDownAdmin.body.errorCode, 'DATABASE_UNAVAILABLE');
    assert.match(dbDownAdmin.body.error, /Database is unavailable/);

    // Authenticated endpoint returns 503 Database unavailable, NOT 401 invalid token
    const dbDownMe = await requestApi(server, 'GET', '/api/auth/me', { token: adminToken });
    assert.equal(dbDownMe.status, 503);
    assert.equal(dbDownMe.body.errorCode, 'DATABASE_UNAVAILABLE');

    // 3. Simulate MongoDB automatic reconnection
    connection.readyState = 1;
    connection.emit('reconnected');

    // Admin login and employee login succeed after reconnection
    const recoveredAdmin = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminSecretPassword99!' }
    });
    assert.equal(recoveredAdmin.status, 200);
    assert.equal(recoveredAdmin.body.user.role, 'admin');

    const recoveredEmployee = await requestApi(server, 'POST', '/api/auth/employee/login', {
      body: { email: 'meera@company.com', password: 'EmployeePassword123!' }
    });
    assert.equal(recoveredEmployee.status, 200);
    assert.equal(recoveredEmployee.body.user.role, 'employee');

    // Invalid admin credentials still return 401 (never database unavailable)
    const badAdmin = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'WrongPassword!' }
    });
    assert.equal(badAdmin.status, 401);
    assert.equal(badAdmin.body.errorCode, 'INVALID_CREDENTIALS');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Admin login does not misclassify unrelated server exceptions as database unavailable', async () => {
  const store = createInMemoryStore();
  await seedAdminFromEnv(
    {
      ADMIN_NAME: 'Primary Admin',
      ADMIN_EMAIL: 'admin@spendflow.io',
      ADMIN_PASSWORD: 'AdminSecretPassword99!'
    },
    store.UserModel
  );
  const connection = new EventEmitter();
  connection.readyState = 1;
  store.UserModel.db = connection;

  // Missing jwtSecret triggers a configuration error after DB lookup succeeds
  const app = createApp({
    jwtSecret: '',
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel
  });
  const server = app.listen(0);

  try {
    const res = await requestApi(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminSecretPassword99!' }
    });
    assert.equal(res.status, 500);
    assert.equal(res.body.errorCode, 'INTERNAL_SERVER_ERROR');
    assert.equal(res.body.error.includes('Database is unavailable'), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
```

### `server/tests/health.test.js`

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { createApp } from '../src/app.js';
import {
  connectDB,
  connectDBWithRetry,
  getDbStatus,
  getMongoDatabaseName,
  getMongoServerErrors,
  getMongoUriDiagnostics,
  initDatabaseManager,
  isMongoConnectionError,
  resetDatabaseManagerForTests,
  sanitizeMongoError,
  shutdownDatabase,
  validateMongoUri
} from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Project } from '../src/models/Project.js';
import { Expense } from '../src/models/Expense.js';

function requestJson(server, path) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method: 'GET'
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            body: JSON.parse(body)
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

test('validateMongoUri rejects missing, placeholder, and non-mongodb URIs', () => {
  assert.throws(() => validateMongoUri(''), /not configured/);
  assert.throws(
    () => validateMongoUri('mongodb+srv://<username>:<password>@<cluster>.mongodb.net/spendflow'),
    /placeholder/
  );
  assert.throws(() => validateMongoUri('https://example.com'), /mongodb:\/\//);
  assert.throws(
    () => validateMongoUri('mongodb+srv://user:p@ss@cluster0.abc.mongodb.net/spendflow'),
    /unencoded "@"/
  );
  assert.doesNotThrow(() => validateMongoUri('mongodb+srv://user:pass@cluster0.abc.mongodb.net/spendflow'));
});

test('getMongoUriDiagnostics extracts safe fields without exposing password', () => {
  const diag = getMongoUriDiagnostics('mongodb+srv://my_user:s3cr@t@cluster0.abc.mongodb.net/spendflow');
  assert.equal(diag.exists, true);
  assert.equal(diag.hostname, 'cluster0.abc.mongodb.net');
  assert.equal(diag.username, 'my_user');
  assert.equal(diag.hasPlaceholder, false);
  assert.equal(diag.hasUnencodedAt, true);
  assert.equal(JSON.stringify(diag).includes('s3cr'), false);
});

test('MongoDB connections use the URI database or default to SpendFlow', () => {
  assert.equal(getMongoDatabaseName('mongodb+srv://user:pass@cluster.example.net/spendflow'), 'spendflow');
  assert.equal(getMongoDatabaseName('mongodb+srv://user:pass@cluster.example.net'), 'spendflow');
  assert.equal(
    getMongoDatabaseName('mongodb://user:pass@localhost:27017/other%20database?retryWrites=true'),
    'other database'
  );
});

test('MongoDB error messages redact credentials embedded in connection strings', () => {
  const safeError = sanitizeMongoError(
    new Error('Failed to connect mongodb+srv://private-user:private-pass@cluster.example.net/test')
  );
  assert.equal(safeError.includes('private-user'), false);
  assert.equal(safeError.includes('private-pass'), false);
  assert.match(safeError, /mongodb\+srv:\/\/\[redacted\]@cluster\.example\.net/);
});

test('MongoDB server diagnostics include sanitized per-node errors', () => {
  const error = {
    reason: {
      servers: new Map([
        [
          'cluster.example.net:27017',
          { error: new Error('TLS handshake failed') }
        ],
        ['healthy.example.net:27017', { error: null }]
      ])
    }
  };

  assert.deepEqual(getMongoServerErrors(error), [
    {
      host: 'cluster.example.net:27017',
      name: 'Error',
      code: null,
      message: 'TLS handshake failed'
    }
  ]);
});

test('connectDB delegates to mongoose.connect with expected timeout', async () => {
  let receivedUri = null;
  let receivedOpts = null;
  const mockMongoose = {
    async connect(uri, opts) {
      receivedUri = uri;
      receivedOpts = opts;
      return { connection: { host: 'mock-host', name: 'spendflow' } };
    }
  };

  const uri = 'mongodb+srv://user:pass@cluster0.abc.mongodb.net/spendflow';
  const result = await connectDB(uri, mockMongoose);

  assert.equal(receivedUri, uri);
  assert.equal(receivedOpts.serverSelectionTimeoutMS, 10000);
  assert.equal(receivedOpts.dbName, 'spendflow');
  assert.equal(result.connection.name, 'spendflow');
});

test('connectDBWithRetry retries transient failures with backoff and stops on auth failures', async () => {
  const retryDelays = [];
  let attempts = 0;
  const result = await connectDBWithRetry('mongodb+srv://user:pass@cluster0.abc.mongodb.net/spendflow', {
    async wait(milliseconds) {
      retryDelays.push(milliseconds);
    },
    async onFailure() {},
    async connect() {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('Temporary network failure');
      }
      return { connection: { name: 'spendflow' } };
    }
  });

  assert.equal(attempts, 2);
  assert.deepEqual(retryDelays, [5000]);
  assert.equal(result.connection.name, 'spendflow');

  let authAttempts = 0;
  await assert.rejects(
    () =>
      connectDBWithRetry('mongodb+srv://user:pass@cluster0.abc.mongodb.net/spendflow', {
        async connect() {
          authAttempts += 1;
          const error = new Error('Authentication failed');
          error.code = 18;
          throw error;
        },
        async wait() {
          assert.fail('Authentication failures should not be retried');
        }
      }),
    /Authentication failed/
  );
  assert.equal(authAttempts, 1);
});

test('core Mongoose schemas are registered for Users, Projects, and Expenses', () => {
  assert.equal(User.modelName, 'User');
  assert.equal(Project.modelName, 'Project');
  assert.equal(Expense.modelName, 'Expense');
  assert.ok(Expense.schema.path('auditHistory'));
  assert.ok(Expense.schema.path('voiceBatchId'));
});

test('GET /api/health returns service and database status', async () => {
  const app = createApp({
    getDbStatusFn: () => ({
      connected: true,
      state: 'connected',
      dbName: 'spendflow',
      host: 'cluster0.mongodb.net',
      error: null
    })
  });

  const server = app.listen(0);
  try {
    const res = await requestJson(server, '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.service, 'spendflow-api');
    assert.equal(res.body.phase, 1);
    assert.equal(res.body.database.connected, true);
    assert.equal(res.body.database.dbName, 'spendflow');

    const notFound = await requestJson(server, '/api/unknown');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.ok, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /api/health distinguishes connected, disconnected, and reconnecting states without leaking secrets', async () => {
  let dbState = {
    connected: false,
    reconnecting: true,
    status: 'reconnecting',
    state: 'disconnected',
    dbName: null,
    host: null,
    reconnectAttempts: 2,
    error: 'Network timeout'
  };

  const app = createApp({
    getDbStatusFn: () => dbState
  });
  const server = app.listen(0);

  try {
    const reconnectingRes = await requestJson(server, '/api/health');
    assert.equal(reconnectingRes.status, 503);
    assert.equal(reconnectingRes.body.ok, false);
    assert.equal(reconnectingRes.body.server.status, 'running');
    assert.equal(reconnectingRes.body.readiness, 'reconnecting');
    assert.equal(reconnectingRes.body.database.reconnecting, true);

    dbState = {
      connected: false,
      reconnecting: false,
      status: 'disconnected',
      state: 'disconnected',
      dbName: null,
      host: null,
      reconnectAttempts: 0,
      error: 'Connection closed'
    };
    const disconnectedRes = await requestJson(server, '/api/health');
    assert.equal(disconnectedRes.status, 503);
    assert.equal(disconnectedRes.body.ok, false);
    assert.equal(disconnectedRes.body.server.status, 'running');
    assert.equal(disconnectedRes.body.readiness, 'not_ready');
    assert.equal(disconnectedRes.body.database.connected, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('connectDB prevents duplicate concurrent connections and handles disconnect/reconnect lifecycle', async () => {
  resetDatabaseManagerForTests();
  const conn = new EventEmitter();
  conn.readyState = 0;
  conn.host = '';
  conn.name = '';

  let connectCalls = 0;
  const mockMongoose = {
    connection: conn,
    async connect() {
      connectCalls += 1;
      conn.readyState = 2;
      await new Promise((resolve) => setTimeout(resolve, 25));
      conn.readyState = 1;
      conn.host = 'mock-atlas-shard';
      conn.name = 'spendflow';
      conn.emit('connected');
      return mockMongoose;
    },
    async disconnect() {
      conn.readyState = 0;
      conn.emit('disconnected');
    }
  };

  const uri = 'mongodb+srv://user:pass@cluster0.abc.mongodb.net/spendflow';
  await Promise.all([connectDB(uri, mockMongoose), connectDB(uri, mockMongoose)]);
  assert.equal(connectCalls, 1);
  assert.equal(getDbStatus(mockMongoose).connected, true);

  // Subsequent connectDB call reuses the open connection
  await connectDB(uri, mockMongoose);
  assert.equal(connectCalls, 1);

  // Simulate driver reconnecting and recovering
  conn.readyState = 2;
  conn.emit('reconnecting');
  assert.equal(getDbStatus(mockMongoose).reconnecting, true);

  conn.readyState = 1;
  conn.emit('reconnected');
  assert.equal(getDbStatus(mockMongoose).connected, true);
  assert.equal(getDbStatus(mockMongoose).reconnecting, false);

  await shutdownDatabase(mockMongoose);
  resetDatabaseManagerForTests();
});

test('initDatabaseManager recovers gracefully when initial connection fails temporarily', async () => {
  resetDatabaseManagerForTests();
  const conn = new EventEmitter();
  conn.readyState = 0;
  let attempts = 0;
  const mockMongoose = {
    connection: conn,
    async connect() {
      attempts += 1;
      const err = new Error('Server selection timed out');
      err.name = 'MongoServerSelectionError';
      throw err;
    },
    async disconnect() {
      conn.readyState = 0;
    }
  };

  const result = await initDatabaseManager('mongodb+srv://user:pass@cluster0.abc.mongodb.net/spendflow', {
    mongooseInstance: mockMongoose
  });
  assert.equal(result.connected, false);
  assert.equal(attempts, 1);
  assert.equal(getDbStatus(mockMongoose).reconnecting, true);

  await shutdownDatabase(mockMongoose);
  resetDatabaseManagerForTests();
});

test('isMongoConnectionError distinguishes driver network failures from application errors', () => {
  const netErr = new Error('Server selection timed out');
  netErr.name = 'MongoServerSelectionError';
  assert.equal(isMongoConnectionError(netErr), true);

  const appErr = new Error('JWT_SECRET is not configured');
  assert.equal(isMongoConnectionError(appErr), false);

  const dupErr = new Error('E11000 duplicate key error');
  dupErr.code = 11000;
  assert.equal(isMongoConnectionError(dupErr), false);
});
```

### `server/tests/paymentProof.test.js`

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import mongoose from 'mongoose';
import { createPaymentProofUploadMiddleware } from '../src/middleware/paymentProofUpload.js';
import { removeApprovedExpenseProof, retryPendingPaymentProofCleanup } from '../src/services/paymentProofCleanup.js';
import {
  buildPaymentProofFilename,
  deletePaymentProofFile
} from '../src/services/paymentProofStorage.js';

test('approved proof cleanup retains failed deletions and retries safely', async () => {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'spendflow-proof-cleanup-'));
  const approvedFilename = buildPaymentProofFilename('application/pdf', 'approved.pdf');
  const rejectedFilename = buildPaymentProofFilename('application/pdf', 'rejected.pdf');
  await fs.promises.writeFile(path.join(directory, approvedFilename), '%PDF-1.7\napproved');
  await fs.promises.writeFile(path.join(directory, rejectedFilename), '%PDF-1.7\nrejected');

  const expenses = [
    {
      _id: new mongoose.Types.ObjectId(),
      status: 'approved',
      proofUrl: '/api/expenses/approved/payment-proof',
      proofFilename: approvedFilename,
      proofOriginalName: 'approved.pdf',
      proofMimeType: 'application/pdf',
      proofSize: 17,
      proofUploadedAt: new Date(),
      proofRemovedAt: null,
      proofCleanupPending: true,
      proofCleanupAttempts: 0
    },
    {
      _id: new mongoose.Types.ObjectId(),
      status: 'rejected',
      proofFilename: rejectedFilename,
      proofCleanupPending: false
    }
  ];
  const ExpenseModel = {
    async find(filter) {
      return expenses.filter(
        (expense) => expense.status === filter.status && expense.proofFilename
      );
    },
    async findOneAndUpdate(filter, update) {
      const expense = expenses.find(
        (item) =>
          String(item._id) === String(filter._id) &&
          item.status === filter.status &&
          item.proofFilename === filter.proofFilename
      );
      if (!expense) return null;
      Object.assign(expense, update.$set || {});
      for (const [field, value] of Object.entries(update.$inc || {})) {
        expense[field] = (Number(expense[field]) || 0) + value;
      }
      return expense;
    }
  };

  let shouldFail = true;
  const deleteFile = async (filename) => {
    if (shouldFail) {
      const error = new Error('Storage unavailable');
      error.code = 'EACCES';
      throw error;
    }
    await deletePaymentProofFile(filename, directory);
  };

  try {
    const approvedExpense = expenses[0];
    assert.equal(
      await removeApprovedExpenseProof(approvedExpense, { ExpenseModel, deleteFile, directory }),
      false
    );
    assert.equal(approvedExpense.proofCleanupPending, true);
    assert.equal(approvedExpense.proofCleanupAttempts, 1);
    assert.equal(approvedExpense.proofFilename, approvedFilename);
    assert.equal(fs.existsSync(path.join(directory, approvedFilename)), true);

    shouldFail = false;
    assert.equal(
      await retryPendingPaymentProofCleanup({ ExpenseModel, deleteFile, directory }),
      1
    );
    assert.equal(approvedExpense.proofFilename, '');
    assert.equal(approvedExpense.proofUrl, '');
    assert.ok(approvedExpense.proofRemovedAt instanceof Date);
    assert.equal(approvedExpense.proofCleanupPending, false);
    assert.equal(fs.existsSync(path.join(directory, approvedFilename)), false);
    assert.equal(fs.existsSync(path.join(directory, rejectedFilename)), true);
    assert.equal(await removeApprovedExpenseProof(expenses[1], { ExpenseModel, deleteFile, directory }), false);
  } finally {
    await fs.promises.rm(directory, { recursive: true, force: true });
  }
});

test('payment proof upload middleware rejects unsupported and oversized files', async () => {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'spendflow-proof-upload-'));
  const app = express();
  app.post('/confirm', createPaymentProofUploadMiddleware({ uploadDir: directory }), (req, res) => {
    res.status(200).json({ fileCount: req.files.length });
  });
  const server = app.listen(0);

  async function sendProof(filename, mimeType, contents) {
    const form = new FormData();
    form.append('proof_0', new Blob([contents], { type: mimeType }), filename);
    return fetch(`http://127.0.0.1:${server.address().port}/confirm`, {
      method: 'POST',
      body: form
    });
  }

  try {
    const unsupported = await sendProof('proof.txt', 'text/plain', 'not a supported format');
    assert.equal(unsupported.status, 400);

    const oversized = await sendProof(
      'large.pdf',
      'application/pdf',
      Buffer.alloc(10 * 1024 * 1024 + 1, 0x41)
    );
    assert.equal(oversized.status, 413);
    assert.deepEqual(await fs.promises.readdir(directory), []);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.promises.rm(directory, { recursive: true, force: true });
  }
});
```

### `server/tests/voiceWorkflow.test.js`

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { seedAdminFromEnv } from '../src/scripts/seedAdmin.js';
import {
  createGeminiExpenseService,
  validateExtractedExpensesPayload
} from '../src/services/geminiExpenseService.js';

const TEST_JWT_SECRET = 'test_phase3_voice_workflow_secret_32_chars';

function createWorkflowStore() {
  const users = [];
  const projects = [];
  const expenses = [];
  const audioSessions = [];

  function wrapDoc(collection, doc) {
    return {
      ...doc,
      async save() {
        this.updatedAt = new Date();
        const idx = collection.findIndex((item) => String(item._id) === String(this._id));
        if (idx >= 0) {
          collection[idx] = this;
        }
        return this;
      },
      async populate() {
        return this;
      },
      toObject() {
        return { ...this };
      },
      toJSON() {
        const copy = { ...this };
        delete copy.tempFilePath;
        return copy;
      }
    };
  }

  function makeQuery(items) {
    let result = [...items];
    const q = {
      populate() {
        return q;
      },
      sort() {
        return q;
      },
      session() {
        return q;
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      }
    };
    return q;
  }

  const UserModel = {
    async findOne(query) {
      return users.find((u) => !query.email || u.email === query.email) || null;
    },
    async findById(id) {
      return users.find((u) => String(u._id) === String(id)) || null;
    },
    find() {
      return makeQuery(users);
    },
    async create(doc) {
      const record = wrapDoc(users, {
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      users.push(record);
      return record;
    }
  };

  const ProjectModel = {
    find(filter = {}) {
      const matched = projects.filter((p) => {
        if (filter.status && p.status !== filter.status) return false;
        if (
          filter.assignedEmployees &&
          !(p.assignedEmployees || []).some((id) => String(id) === String(filter.assignedEmployees))
        ) {
          return false;
        }
        return true;
      });
      return makeQuery(matched);
    },
    findById(id) {
      const found = projects.find((p) => String(p._id) === String(id)) || null;
      return {
        session() {
          return Promise.resolve(found);
        },
        then(resolve, reject) {
          return Promise.resolve(found).then(resolve, reject);
        }
      };
    },
    async create(doc) {
      const record = wrapDoc(projects, {
        _id: new mongoose.Types.ObjectId(),
        approvedSpent: 0,
        pendingReserved: 0,
        rejectedAmount: 0,
        remainingBudget: doc.budget,
        availableBudgetAfterPending: doc.budget,
        assignedEmployees: [],
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      projects.push(record);
      return record;
    },
    async findByIdAndUpdate(id, update) {
      const proj = projects.find((p) => String(p._id) === String(id));
      if (!proj) return null;
      Object.assign(proj, update.$set || {});
      return proj;
    }
  };

  const AudioSessionModel = {
    async countDocuments() {
      return audioSessions.length;
    },
    async findOne(query = {}) {
      return (
        audioSessions.find((s) => {
          if (query.sessionCode && s.sessionCode !== query.sessionCode) return false;
          if (query.employeeId && String(s.employeeId) !== String(query.employeeId)) return false;
          if (query.idempotencyKey && s.idempotencyKey !== query.idempotencyKey) return false;
          return true;
        }) || null
      );
    },
    async findById(id) {
      return audioSessions.find((s) => String(s._id) === String(id)) || null;
    },
    find(filter = {}) {
      const matched = audioSessions.filter(
        (s) => !filter.employeeId || String(s.employeeId) === String(filter.employeeId)
      );
      return makeQuery(matched);
    },
    async create(doc) {
      const record = wrapDoc(audioSessions, {
        _id: new mongoose.Types.ObjectId(),
        audioDeleted: false,
        audioDeletedAt: null,
        audioDeletionError: '',
        extractedExpenses: [],
        confirmedExpenseIds: [],
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      audioSessions.push(record);
      return record;
    },
    async findOneAndUpdate(filter, update) {
      const found = audioSessions.find(
        (s) => String(s._id) === String(filter._id) && s.status === filter.status
      );
      if (!found) return null;
      Object.assign(found, update.$set || {});
      return found;
    }
  };

  const ExpenseModel = {
    find(filter = {}) {
      const matched = expenses.filter((e) => {
        if (filter._id && String(e._id) !== String(filter._id)) return false;
        if (filter.isDeleted !== undefined && Boolean(e.isDeleted) !== filter.isDeleted) return false;
        if (filter.employeeId && String(e.employeeId) !== String(filter.employeeId)) return false;
        if (filter.projectId && String(e.projectId) !== String(filter.projectId)) return false;
        if (filter.audioSessionId && String(e.audioSessionId) !== String(filter.audioSessionId))
          return false;
        if (filter.status && e.status !== filter.status) return false;
        if (filter.category && e.category !== filter.category) return false;
        if (filter.submissionSource && e.submissionSource !== filter.submissionSource) return false;
        return true;
      });
      return makeQuery(matched);
    },
    findById(id) {
      const found = expenses.find((e) => String(e._id) === String(id)) || null;
      const q = {
        populate() {
          return q;
        },
        then(resolve, reject) {
          return Promise.resolve(found).then(resolve, reject);
        }
      };
      return q;
    },
    async create(doc) {
      const record = wrapDoc(expenses, {
        _id: new mongoose.Types.ObjectId(),
        auditHistory: [],
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      expenses.push(record);
      return record;
    },
    async findOneAndUpdate(filter, update) {
      const found = expenses.find(
        (expense) =>
          String(expense._id) === String(filter._id) &&
          (!filter.status || expense.status === filter.status) &&
          (!filter.proofFilename || expense.proofFilename === filter.proofFilename)
      );
      if (!found) return null;
      Object.assign(found, update.$set || {});
      for (const [field, value] of Object.entries(update.$inc || {})) {
        found[field] = (Number(found[field]) || 0) + value;
      }
      return found;
    },
    async deleteMany(filter) {
      const ids = new Set((filter._id?.$in || []).map(String));
      const before = expenses.length;
      for (let index = expenses.length - 1; index >= 0; index -= 1) {
        if (ids.has(String(expenses[index]._id))) expenses.splice(index, 1);
      }
      return { deletedCount: before - expenses.length };
    }
  };

  return {
    users,
    projects,
    expenses,
    audioSessions,
    UserModel,
    ProjectModel,
    ExpenseModel,
    AudioSessionModel
  };
}

function requestJson(server, method, reqPath, { body, token } = {}) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }

    if (token) headers.Authorization = `Bearer ${token}`;

    const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => {
        raw += c;
      });
      res.on('end', () => {
        resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function requestMultipart(server, method, reqPath, { formData, token } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await fetch(`http://127.0.0.1:${server.address().port}${reqPath}`, {
    method,
    headers,
    body: formData
  });
  return { status: response.status, body: await response.json() };
}

async function requestBinary(server, reqPath, token) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}${reqPath}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  return { status: response.status, body: Buffer.from(await response.arrayBuffer()) };
}

async function uploadMultipartAudio(server, { token, projectId, filename, contentType, buffer, idempotencyKey }) {
  const { port } = server.address();
  const form = new FormData();
  form.append('projectId', projectId);
  form.append('audio', new Blob([buffer], { type: contentType }), filename);

  const headers = { Authorization: `Bearer ${token}` };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const res = await fetch(`http://127.0.0.1:${port}/api/audio-expenses/upload`, {
    method: 'POST',
    headers,
    body: form
  });
  return { status: res.status, body: await res.json() };
}

test('End-to-end voice expense workflow: Arun -> Client A -> Gemini -> Confirm -> Admin Approve/Reject -> Project Budget', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spendflow-audio-test-'));
  const proofDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spendflow-proof-test-'));
  const store = createWorkflowStore();

  await seedAdminFromEnv(
    {
      ADMIN_NAME: 'Admin Lokesh',
      ADMIN_EMAIL: 'admin@spendflow.io',
      ADMIN_PASSWORD: 'AdminPassword123!'
    },
    store.UserModel
  );

  const mockGeminiService = {
    async processAudioFile() {
      return validateExtractedExpensesPayload({
        transcript: 'Innaiku Client A project-ku client meeting travel 500 rupees, workshop materials 2000 rupees, lunch 800 rupees spend pannirukken.',
        detectedLanguages: ['Tanglish', 'English'],
        expenses: [
          {
            category: 'Travel',
            amount: 500,
            currency: 'INR',
            description: 'Client meeting travel',
            expenseDate: '2026-12-18',
            _id: 'malicious_ai_id',
            status: 'approved'
          },
          {
            category: 'Materials',
            amount: 2000,
            currency: 'INR',
            description: 'Workshop materials',
            expenseDate: '2026-12-18'
          },
          {
            category: 'Food',
            amount: 800,
            currency: 'INR',
            description: 'Lunch',
            expenseDate: '2026-12-18'
          }
        ],
        totalAmount: 999999
      });
    }
  };

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    uploadDir: tempDir,
    geminiService: mockGeminiService,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel,
    AudioSessionModel: store.AudioSessionModel,
    paymentProofUploadDir: proofDir
  });
  const server = app.listen(0);

  try {
    // Register Arun & another employee Priya
    const arunRes = await requestJson(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Arun', email: 'arun@company.com', password: 'ArunPassword123!' }
    });
    const priyaRes = await requestJson(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Priya', email: 'priya@company.com', password: 'PriyaPassword123!' }
    });
    const adminRes = await requestJson(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin@spendflow.io', password: 'AdminPassword123!' }
    });

    const arunToken = arunRes.body.token;
    const priyaToken = priyaRes.body.token;
    const adminToken = adminRes.body.token;

    // Create Client A project (Budget = 1,00,000) and assign ONLY Arun
    const projRes = await requestJson(server, 'POST', '/api/admin/projects', {
      token: adminToken,
      body: {
        name: 'Client A Website Development',
        code: 'CLIENT-A',
        budget: 100000,
        assignedEmployees: [arunRes.body.user.id]
      }
    });
    assert.equal(projRes.status, 201);
    const clientAId = projRes.body.project._id;

    // Unassigned employee Priya cannot access or upload to Client A
    const priyaProjects = await requestJson(server, 'GET', '/api/projects', { token: priyaToken });
    assert.equal(priyaProjects.body.projects.length, 0);

    const priyaUpload = await uploadMultipartAudio(server, {
      token: priyaToken,
      projectId: String(clientAId),
      filename: 'unassigned.webm',
      contentType: 'audio/webm',
      buffer: Buffer.from('FAKE_WEBM_DATA')
    });
    assert.equal(priyaUpload.status, 403);
    assert.equal(fs.readdirSync(tempDir).length, 0);

    // 1. Arun uploads audio successfully (with idempotency key)
    const uploadRes = await uploadMultipartAudio(server, {
      token: arunToken,
      projectId: String(clientAId),
      filename: 'arun-expenses.mp3',
      contentType: 'audio/mpeg',
      buffer: Buffer.from('FAKE_MP3_AUDIO_BYTES'),
      idempotencyKey: 'arun-upload-1'
    });
    assert.equal(uploadRes.status, 201);
    const sessionId = uploadRes.body.session._id;
    assert.equal(uploadRes.body.session.status, 'uploaded');
    assert.equal(uploadRes.body.session.tempFilePath, undefined); // internal path never exposed

    // Duplicate upload with same idempotencyKey returns existing session without creating new file
    const dupUploadRes = await uploadMultipartAudio(server, {
      token: arunToken,
      projectId: String(clientAId),
      filename: 'arun-expenses.mp3',
      contentType: 'audio/mpeg',
      buffer: Buffer.from('FAKE_MP3_AUDIO_BYTES'),
      idempotencyKey: 'arun-upload-1'
    });
    assert.equal(dupUploadRes.status, 200);
    assert.equal(dupUploadRes.body.duplicate, true);
    assert.equal(store.audioSessions.length, 1);

    // 2 & 3. Transcription + Gemini extraction returns 3 editable items (never trusting AI total or injected _id/status)
    const processRes = await requestJson(server, 'POST', `/api/audio-expenses/${sessionId}/process`, {
      token: arunToken,
      body: {}
    });
    assert.equal(processRes.status, 200);
    assert.equal(processRes.body.session.status, 'extracted');
    assert.equal(processRes.body.session.audioDeleted, true);
    assert.equal(processRes.body.session.tempFilePath, undefined);
    assert.equal(fs.readdirSync(tempDir).length, 0);
    assert.equal(processRes.body.session.extractedExpenses.length, 3);
    assert.equal(processRes.body.session.extractedTotalAmount, 3300);
    // 4. Before confirmation, zero Expense documents exist
    assert.equal(store.expenses.length, 0);

    // 5 & 6. Arun confirms -> 3 separate Expense documents created, temp audio deleted
    const confirmedRows = processRes.body.session.extractedExpenses.map((expense) => ({
      ...expense,
      paymentType: 'UPI / GPay'
    }));
    const invalidProofForm = new FormData();
    invalidProofForm.append('expenses', JSON.stringify(confirmedRows));
    invalidProofForm.append('confirmIdempotencyKey', 'confirm-1');
    invalidProofForm.append(
      'proof_0',
      new Blob(['not a PDF'], { type: 'application/pdf' }),
      'invalid-proof.pdf'
    );
    const invalidProof = await requestMultipart(
      server,
      'POST',
      `/api/audio-expenses/${sessionId}/confirm`,
      { token: arunToken, formData: invalidProofForm }
    );
    assert.equal(invalidProof.status, 400);
    assert.equal(store.audioSessions[0].status, 'extracted');
    assert.equal(store.expenses.length, 0);
    assert.equal(fs.readdirSync(proofDir).length, 0);

    const confirmForm = new FormData();
    confirmForm.append('expenses', JSON.stringify(confirmedRows));
    confirmForm.append('confirmIdempotencyKey', 'confirm-1');
    confirmedRows.forEach((_expense, index) => {
      confirmForm.append(
        `proof_${index}`,
        new Blob([`%PDF-1.7\npayment proof ${index}`], { type: 'application/pdf' }),
        `expense-${index}.pdf`
      );
    });
    const confirmRes = await requestMultipart(
      server,
      'POST',
      `/api/audio-expenses/${sessionId}/confirm`,
      { token: arunToken, formData: confirmForm }
    );
    assert.equal(confirmRes.status, 201);
    assert.equal(confirmRes.body.expenses.length, 3);
    assert.equal(confirmRes.body.session.audioDeleted, true);
    assert.equal(fs.readdirSync(tempDir).length, 0);
    assert.equal(fs.readdirSync(proofDir).length, 3);
    assert.deepEqual(
      confirmRes.body.expenses.map((expense) => expense.proofOriginalName),
      ['expense-0.pdf', 'expense-1.pdf', 'expense-2.pdf']
    );
    assert.ok(confirmRes.body.expenses.every((expense) => expense.status === 'pending'));
    assert.ok(confirmRes.body.expenses.every((expense) => expense.submissionSource === 'voice'));
    assert.ok(confirmRes.body.expenses.every((expense) => String(expense.audioSessionId) === String(sessionId)));

    // Duplicate confirmation does NOT create duplicate records
    const duplicateConfirmForm = new FormData();
    duplicateConfirmForm.append('expenses', JSON.stringify(confirmedRows));
    duplicateConfirmForm.append(
      'proof_0',
      new Blob(['%PDF-1.7\nduplicate'], { type: 'application/pdf' }),
      'duplicate.pdf'
    );
    const dupConfirmRes = await requestMultipart(
      server,
      'POST',
      `/api/audio-expenses/${sessionId}/confirm`,
      { token: arunToken, formData: duplicateConfirmForm }
    );
    assert.equal(dupConfirmRes.status, 200);
    assert.equal(dupConfirmRes.body.alreadyConfirmed, true);
    assert.equal(store.expenses.length, 3);
    assert.equal(fs.readdirSync(proofDir).length, 3);

    // 7. Employee dashboard shows 3 pending expenses (₹3,300)
    const arunDash = await requestJson(server, 'GET', '/api/expenses', { token: arunToken });
    assert.equal(arunDash.status, 200);
    assert.equal(arunDash.body.expenses.length, 3);
    assert.equal(arunDash.body.summary.pendingAmount, 3300);

    // Priya cannot see Arun's expenses or audio session
    const priyaDash = await requestJson(server, 'GET', '/api/expenses', { token: priyaToken });
    assert.equal(priyaDash.body.expenses.length, 0);
    const priyaSess = await requestJson(server, 'GET', `/api/audio-expenses/${sessionId}`, {
      token: priyaToken
    });
    assert.equal(priyaSess.status, 403);

    // Arun cannot approve expenses (403)
    const travelExpense = store.expenses.find((e) => e.category === 'Travel');
    const materialsExpense = store.expenses.find((e) => e.category === 'Materials');
    const lunchExpense = store.expenses.find((e) => e.category === 'Food');
    const unauthorizedProof = await requestJson(
      server,
      'GET',
      `/api/expenses/${travelExpense._id}/payment-proof`,
      { token: priyaToken }
    );
    assert.equal(unauthorizedProof.status, 403);
    const adminProofView = await requestBinary(
      server,
      `/api/expenses/${travelExpense._id}/payment-proof`,
      adminToken
    );
    assert.equal(adminProofView.status, 200);
    assert.match(adminProofView.body.toString(), /^%PDF-/);
    const ownerProofView = await requestBinary(
      server,
      `/api/expenses/${travelExpense._id}/payment-proof`,
      arunToken
    );
    assert.equal(ownerProofView.status, 200);

    const arunApproveAttempt = await requestJson(
      server,
      'PATCH',
      `/api/admin/expenses/${travelExpense._id}/approve`,
      { token: arunToken }
    );
    assert.equal(arunApproveAttempt.status, 403);

    // 8. Admin sees all 3 pending expenses and session details
    const adminExpenses = await requestJson(server, 'GET', '/api/admin/expenses', { token: adminToken });
    assert.equal(adminExpenses.status, 200);
    assert.equal(adminExpenses.body.expenses.length, 3);

    // 9. Admin approves Travel (₹500) and Materials (₹2,000) via bulk/individual
    const app1 = await requestJson(server, 'PATCH', `/api/admin/expenses/${travelExpense._id}/approve`, {
      token: adminToken,
      body: { note: 'Verified travel' }
    });
    assert.equal(app1.status, 200);
    assert.equal(travelExpense.proofFilename, '');
    assert.ok(travelExpense.proofRemovedAt);
    assert.equal(fs.readdirSync(proofDir).length, 2);
    const app2 = await requestJson(
      server,
      'PATCH',
      `/api/admin/expenses/${materialsExpense._id}/approve`,
      { token: adminToken, body: { note: 'Verified materials' } }
    );
    assert.equal(app2.status, 200);
    assert.equal(materialsExpense.proofFilename, '');
    assert.ok(materialsExpense.proofRemovedAt);
    assert.equal(fs.readdirSync(proofDir).length, 1);

    // 10. Rejecting without a reason fails (400); rejecting Lunch (₹800) with reason succeeds
    const rejectMissingReason = await requestJson(
      server,
      'PATCH',
      `/api/admin/expenses/${lunchExpense._id}/reject`,
      { token: adminToken, body: { rejectionReason: '   ' } }
    );
    assert.equal(rejectMissingReason.status, 400);

    const rejectLunch = await requestJson(
      server,
      'PATCH',
      `/api/admin/expenses/${lunchExpense._id}/reject`,
      { token: adminToken, body: { rejectionReason: 'Meals not covered for local client visit' } }
    );
    assert.equal(rejectLunch.status, 200);
    assert.ok(lunchExpense.proofFilename);
    assert.equal(fs.readdirSync(proofDir).length, 1);
    const rejectedProofRetained = await requestBinary(
      server,
      `/api/expenses/${lunchExpense._id}/payment-proof`,
      adminToken
    );
    assert.equal(rejectedProofRetained.status, 200);

    // 11. Employee dashboard reflects updated statuses
    const arunUpdatedDash = await requestJson(server, 'GET', '/api/expenses', { token: arunToken });
    assert.equal(arunUpdatedDash.body.summary.approvedAmount, 2500);
    assert.equal(arunUpdatedDash.body.summary.rejectedAmount, 800);
    assert.equal(arunUpdatedDash.body.summary.pendingAmount, 0);

    // 12 & 13. Project approved spending = ₹2,500, remaining budget = ₹97,500
    const adminProjects = await requestJson(server, 'GET', '/api/admin/projects', { token: adminToken });
    const clientA = adminProjects.body.projects[0];
    assert.equal(clientA.approvedSpent, 2500);
    assert.equal(clientA.pendingReserved, 0);
    assert.equal(clientA.rejectedAmount, 800);
    assert.equal(clientA.remainingBudget, 97500);
    assert.equal(clientA.availableBudgetAfterPending, 97500);

    // Audit records exist for every expense decision
    assert.equal(travelExpense.auditHistory.length, 2);
    assert.equal(travelExpense.auditHistory[1].action, 'approved');
    assert.equal(lunchExpense.auditHistory.length, 2);
    assert.equal(lunchExpense.auditHistory[1].action, 'rejected');
    assert.equal(lunchExpense.rejectionReason, 'Meals not covered for local client visit');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
    fs.rmSync(proofDir, { recursive: true, force: true });
  }
});

test('Payment proof is mandatory and must match the expense amount before submitting to admin', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spendflow-proof-verify-audio-'));
  const proofDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spendflow-proof-verify-files-'));
  const store = createWorkflowStore();

  const mockGeminiService = {
    async processAudioFile() {
      return validateExtractedExpensesPayload({
        transcript: 'Development server expense 30000 rupees',
        expenses: [
          {
            category: 'Development',
            amount: 10000,
            currency: 'INR',
            description: 'Development server',
            expenseDate: '2026-12-18'
          }
        ]
      });
    },
    async verifyPaymentProofAmount({ expectedAmount, expectedCurrency = 'INR' }) {
      const detectedAmount = 30000;
      const expectedRounded = Math.round(Number(expectedAmount) * 100) / 100;
      return {
        amountVisible: true,
        detectedAmount,
        expectedAmount: expectedRounded,
        currency: expectedCurrency,
        paymentApp: 'GPay',
        notes: 'Read ₹30,000 from GPay screenshot',
        matches: Math.abs(detectedAmount - expectedRounded) < 0.01
      };
    }
  };

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    uploadDir: tempDir,
    paymentProofUploadDir: proofDir,
    geminiService: mockGeminiService,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel,
    AudioSessionModel: store.AudioSessionModel
  });
  const server = app.listen(0);

  try {
    const empRes = await requestJson(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Lokesh', email: 'lokesh-proof@company.com', password: 'Password123!' }
    });
    const token = empRes.body.token;
    const project = await store.ProjectModel.create({
      name: 'ISSM WEBSITE',
      code: 'CLIENT-3',
      budget: 100000,
      status: 'active',
      assignedEmployees: [empRes.body.user.id]
    });

    const uploadRes = await uploadMultipartAudio(server, {
      token,
      projectId: String(project._id),
      filename: 'voice.webm',
      contentType: 'audio/webm',
      buffer: Buffer.from('WEBM_AUDIO_BYTES')
    });
    const sessionId = uploadRes.body.session._id;

    const procRes = await requestJson(server, 'POST', `/api/audio-expenses/${sessionId}/process`, {
      token,
      body: {}
    });
    assert.equal(procRes.status, 200);

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

    // 1. Verify-proof detects mismatch when entered amount is 10000 and GPay proof shows 30000
    const mismatchVerifyForm = new FormData();
    mismatchVerifyForm.append('proof', new Blob([pngHeader], { type: 'image/png' }), 'gpay.png');
    mismatchVerifyForm.append('expectedAmount', '10000');
    mismatchVerifyForm.append('expectedCurrency', 'INR');
    const mismatchVerify = await requestMultipart(server, 'POST', '/api/audio-expenses/verify-proof', {
      token,
      formData: mismatchVerifyForm
    });
    assert.equal(mismatchVerify.status, 200);
    assert.equal(mismatchVerify.body.verification.detectedAmount, 30000);
    assert.equal(mismatchVerify.body.verification.matches, false);

    // 2. Confirm without proof fails (400 mandatory)
    const missingProofForm = new FormData();
    missingProofForm.append('expenses', JSON.stringify(procRes.body.session.extractedExpenses));
    const missingProofRes = await requestMultipart(
      server,
      'POST',
      `/api/audio-expenses/${sessionId}/confirm`,
      { token, formData: missingProofForm }
    );
    assert.equal(missingProofRes.status, 400);
    assert.match(missingProofRes.body.error, /mandatory/i);
    assert.equal(store.expenses.length, 0);

    // 3. Confirm with mismatched amount (10000 vs proof 30000) fails (400) and leaves no files/expenses
    const mismatchConfirmForm = new FormData();
    mismatchConfirmForm.append('expenses', JSON.stringify(procRes.body.session.extractedExpenses));
    mismatchConfirmForm.append('proof_0', new Blob([pngHeader], { type: 'image/png' }), 'gpay.png');
    const mismatchConfirmRes = await requestMultipart(
      server,
      'POST',
      `/api/audio-expenses/${sessionId}/confirm`,
      { token, formData: mismatchConfirmForm }
    );
    assert.equal(mismatchConfirmRes.status, 400);
    assert.match(mismatchConfirmRes.body.error, /does not match/i);
    assert.equal(store.expenses.length, 0);
    assert.equal(fs.readdirSync(proofDir).length, 0);

    // 4. Updating amount to 30000 matches GPay proof and succeeds (201)
    const matchingRows = procRes.body.session.extractedExpenses.map((row) => ({
      ...row,
      amount: 30000,
      paymentType: 'UPI / GPay'
    }));
    const matchConfirmForm = new FormData();
    matchConfirmForm.append('expenses', JSON.stringify(matchingRows));
    matchConfirmForm.append('proof_0', new Blob([pngHeader], { type: 'image/png' }), 'gpay.png');
    const matchConfirmRes = await requestMultipart(
      server,
      'POST',
      `/api/audio-expenses/${sessionId}/confirm`,
      { token, formData: matchConfirmForm }
    );
    assert.equal(matchConfirmRes.status, 201);
    assert.equal(store.expenses.length, 1);
    assert.equal(store.expenses[0].amount, 30000);
    assert.equal(fs.readdirSync(proofDir).length, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
    fs.rmSync(proofDir, { recursive: true, force: true });
  }
});

test('Rejects invalid audio files, invalid AI JSON extraction, and failed processing without creating partial expenses', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spendflow-audio-err-'));
  const store = createWorkflowStore();

  let shouldFailProcessing = true;
  const flakyGeminiService = {
    async processAudioFile() {
      if (shouldFailProcessing) {
        throw new Error('Upstream Gemini API timeout');
      }
      return validateExtractedExpensesPayload({
        transcript: 'Travel 400 rupees',
        expenses: [
          { category: 'Travel', amount: 400, currency: 'INR', description: 'Bus fare', expenseDate: '2026-12-18' }
        ]
      });
    }
  };

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    uploadDir: tempDir,
    maxAudioSizeMb: 1,
    geminiService: flakyGeminiService,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel,
    AudioSessionModel: store.AudioSessionModel
  });
  const server = app.listen(0);

  try {
    const empRes = await requestJson(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Karthik', email: 'karthik@company.com', password: 'Password123!' }
    });
    const token = empRes.body.token;
    const proj = await store.ProjectModel.create({
      name: 'Beta Project',
      code: 'BETA-1',
      budget: 10000,
      status: 'active',
      assignedEmployees: [empRes.body.user.id]
    });

    // Reject unsupported file format
    const badMime = await uploadMultipartAudio(server, {
      token,
      projectId: String(proj._id),
      filename: 'notes.txt',
      contentType: 'text/plain',
      buffer: Buffer.from('not audio')
    });
    assert.equal(badMime.status, 400);

    // Reject empty audio
    const emptyAudio = await uploadMultipartAudio(server, {
      token,
      projectId: String(proj._id),
      filename: 'empty.wav',
      contentType: 'audio/wav',
      buffer: Buffer.alloc(0)
    });
    assert.equal(emptyAudio.status, 400);

    // Reject oversized audio (> 1 MB limit in test)
    const oversized = await uploadMultipartAudio(server, {
      token,
      projectId: String(proj._id),
      filename: 'huge.mp3',
      contentType: 'audio/mpeg',
      buffer: Buffer.alloc(1024 * 1024 + 100, 1)
    });
    assert.equal(oversized.status, 413);

    // Upload valid audio -> fail AI processing -> zero partial expenses -> retry succeeds
    const validUpload = await uploadMultipartAudio(server, {
      token,
      projectId: String(proj._id),
      filename: 'valid.wav',
      contentType: 'audio/wav',
      buffer: Buffer.from('RIFF_WAV_DATA')
    });
    assert.equal(validUpload.status, 201);
    const sessionId = validUpload.body.session._id;

    const failedProcess = await requestJson(server, 'POST', `/api/audio-expenses/${sessionId}/process`, {
      token,
      body: {}
    });
    assert.equal(failedProcess.status, 422);
    assert.equal(failedProcess.body.session.status, 'failed');
    assert.equal(store.expenses.length, 0);

    // Confirming a failed session is blocked
    const confirmFailed = await requestJson(server, 'POST', `/api/audio-expenses/${sessionId}/confirm`, {
      token,
      body: { expenses: [{ category: 'Travel', amount: 400, description: 'Bus' }] }
    });
    assert.equal(confirmFailed.status, 400);
    assert.equal(store.expenses.length, 0);

    // Retry succeeds cleanly
    shouldFailProcessing = false;
    const retryProcess = await requestJson(server, 'POST', `/api/audio-expenses/${sessionId}/process`, {
      token,
      body: { forceReprocess: true }
    });
    assert.equal(retryProcess.status, 200);
    assert.equal(retryProcess.body.session.status, 'extracted');

    // Invalid AI payload validator checks
    assert.throws(
      () =>
        validateExtractedExpensesPayload({
          transcript: 'Travel',
          expenses: [{ category: 'Travel', amount: 0, description: 'Missing amount' }]
        }),
      /invalid amount/i
    );
    assert.throws(
      () => validateExtractedExpensesPayload({ transcript: '', expenses: [] }),
      /empty transcript/i
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Gemini service enforces configured timeout, retries transient errors safely, and preserves temp audio on failure', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spendflow-gemini-timeout-'));
  const store = createWorkflowStore();

  // 1. Verify timeout fires cleanly when Gemini stalls and preserves temp audio + zero expenses
  let callCountTimeout = 0;
  const stallingClient = {
    models: {
      generateContent({ config }) {
        callCountTimeout += 1;
        return new Promise((_resolve, reject) => {
          config.abortSignal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
    }
  };

  const timeoutGeminiService = createGeminiExpenseService({
    model: 'gemini-2.5-flash',
    timeoutMs: 40,
    maxRetries: 1,
    retryDelayMs: 10,
    aiClient: stallingClient
  });

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    uploadDir: tempDir,
    geminiService: timeoutGeminiService,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel,
    AudioSessionModel: store.AudioSessionModel
  });
  const server = app.listen(0);

  try {
    const empRes = await requestJson(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Meera', email: 'meera@company.com', password: 'Password123!' }
    });
    const token = empRes.body.token;
    const proj = await store.ProjectModel.create({
      name: 'Gamma Project',
      code: 'GAMMA-1',
      budget: 25000,
      status: 'active',
      assignedEmployees: [empRes.body.user.id]
    });

    const uploadRes = await uploadMultipartAudio(server, {
      token,
      projectId: String(proj._id),
      filename: 'meera.webm',
      contentType: 'audio/webm',
      buffer: Buffer.from('WEBM_TEST_AUDIO')
    });
    assert.equal(uploadRes.status, 201);
    const sessionId = uploadRes.body.session._id;

    const timedOutProcess = await requestJson(server, 'POST', `/api/audio-expenses/${sessionId}/process`, {
      token,
      body: {}
    });
    assert.equal(timedOutProcess.status, 504);
    assert.match(timedOutProcess.body.error, /Upstream Gemini API timeout/i);
    assert.equal(callCountTimeout, 2); // initial attempt + 1 retry
    assert.equal(timedOutProcess.body.session.status, 'failed');
    assert.equal(store.expenses.length, 0);
    assert.equal(fs.readdirSync(tempDir).length, 1); // temp audio preserved on failure

    // 2. Verify retry succeeds on transient 503 without creating duplicate sessions or expenses
    let transientAttempts = 0;
    const transientClient = {
      models: {
        async generateContent() {
          transientAttempts += 1;
          if (transientAttempts === 1) {
            const err = new Error('Service temporarily unavailable');
            err.status = 503;
            throw err;
          }
          return {
            text: JSON.stringify({
              transcript: 'Auto fare 150 rupees',
              detectedLanguages: ['English'],
              expenses: [
                {
                  category: 'Travel',
                  amount: 150,
                  currency: 'INR',
                  description: 'Auto fare',
                  expenseDate: '2026-12-18'
                }
              ]
            })
          };
        }
      }
    };

    const retryService = createGeminiExpenseService({
      model: 'gemini-2.5-flash',
      timeoutMs: 1000,
      maxRetries: 2,
      retryDelayMs: 5,
      aiClient: transientClient
    });
    const sessionRecord = store.audioSessions[0];
    const extracted = await retryService.processAudioFile({
      filePath: sessionRecord.tempFilePath,
      mimeType: 'audio/webm',
      projectName: 'Gamma Project'
    });
    assert.equal(transientAttempts, 2);
    assert.equal(extracted.expenses.length, 1);
    assert.equal(extracted.totalAmount, 150);
    assert.equal(store.expenses.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Vercel Blob storage lifecycle deletes temp audio after extraction and deletes proof on admin approval', async () => {
  const store = createWorkflowStore();
  await seedAdminFromEnv(
    {
      ADMIN_EMAIL: 'admin-blob@spendflow.io',
      ADMIN_PASSWORD: 'AdminBlobPassword123!'
    },
    store.UserModel
  );

  const blobObjects = new Map();
  const mockBlobClient = {
    async put(pathname, body, options = {}) {
      const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
      const url = `https://demo-store.private.blob.vercel-storage.com/${pathname}`;
      blobObjects.set(url, {
        pathname,
        buffer,
        contentType: options.contentType || 'application/octet-stream'
      });
      return { url, pathname };
    },
    async get(urlOrPathname) {
      let key = urlOrPathname;
      if (!blobObjects.has(key)) {
        for (const [candidateUrl, entry] of blobObjects.entries()) {
          if (entry.pathname === urlOrPathname) {
            key = candidateUrl;
            break;
          }
        }
      }
      const entry = blobObjects.get(key);
      if (!entry) return null;
      return {
        statusCode: 200,
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue(entry.buffer);
            controller.close();
          }
        }),
        blob: {
          url: key,
          pathname: entry.pathname,
          contentType: entry.contentType,
          size: entry.buffer.length
        }
      };
    },
    async del(urlOrPathname) {
      if (blobObjects.has(urlOrPathname)) {
        blobObjects.delete(urlOrPathname);
        return;
      }
      for (const [candidateUrl, entry] of blobObjects.entries()) {
        if (entry.pathname === urlOrPathname) {
          blobObjects.delete(candidateUrl);
        }
      }
    }
  };

  let receivedAudioBufferLength = 0;
  const mockGeminiService = {
    async processAudioFile({ buffer }) {
      receivedAudioBufferLength = buffer ? buffer.length : 0;
      return validateExtractedExpensesPayload({
        transcript: 'Office mouse 1200 rupees',
        expenses: [
          {
            category: 'Equipment',
            amount: 1200,
            currency: 'INR',
            description: 'Office mouse',
            expenseDate: '2026-12-18'
          }
        ]
      });
    },
    async verifyPaymentProofAmount({ expectedAmount }) {
      return {
        amountVisible: true,
        detectedAmount: 1200,
        expectedAmount: Number(expectedAmount),
        currency: 'INR',
        paymentApp: 'GPay',
        matches: Number(expectedAmount) === 1200
      };
    }
  };

  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    blobClient: mockBlobClient,
    geminiService: mockGeminiService,
    UserModel: store.UserModel,
    ProjectModel: store.ProjectModel,
    ExpenseModel: store.ExpenseModel,
    AudioSessionModel: store.AudioSessionModel
  });
  const server = app.listen(0);

  try {
    const empRes = await requestJson(server, 'POST', '/api/auth/employee/register', {
      body: { name: 'Blob User', email: 'blob-user@company.com', password: 'Password123!' }
    });
    const adminRes = await requestJson(server, 'POST', '/api/auth/admin/login', {
      body: { email: 'admin-blob@spendflow.io', password: 'AdminBlobPassword123!' }
    });
    const empToken = empRes.body.token;
    const adminToken = adminRes.body.token;

    const projRes = await requestJson(server, 'POST', '/api/admin/projects', {
      token: adminToken,
      body: {
        name: 'Cloud Deployment',
        code: 'CLOUD-1',
        budget: 50000,
        assignedEmployees: [empRes.body.user.id]
      }
    });
    assert.equal(projRes.status, 201);

    // 1. Upload audio -> stored temporarily in Vercel Blob
    const uploadRes = await uploadMultipartAudio(server, {
      token: empToken,
      projectId: projRes.body.project._id,
      filename: 'cloud.webm',
      contentType: 'audio/webm',
      buffer: Buffer.from('BLOB_AUDIO_PAYLOAD')
    });
    assert.equal(uploadRes.status, 201);
    assert.equal(blobObjects.size, 1);
    const sessionId = uploadRes.body.session._id;

    // 2. Process audio -> Gemini receives Blob audio, then temp audio Blob is immediately deleted
    const procRes = await requestJson(server, 'POST', `/api/audio-expenses/${sessionId}/process`, {
      token: empToken,
      body: {}
    });
    assert.equal(procRes.status, 200);
    assert.equal(receivedAudioBufferLength, Buffer.from('BLOB_AUDIO_PAYLOAD').length);
    assert.equal(procRes.body.session.audioDeleted, true);
    assert.equal(blobObjects.size, 0);

    // 3. Confirm with GPay PNG proof -> stored temporarily in Vercel Blob
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const confirmForm = new FormData();
    confirmForm.append(
      'expenses',
      JSON.stringify(
        procRes.body.session.extractedExpenses.map((row) => ({
          ...row,
          paymentType: 'UPI / GPay'
        }))
      )
    );
    confirmForm.append('proof_0', new Blob([pngHeader], { type: 'image/png' }), 'gpay-1200.png');
    const confirmRes = await requestMultipart(
      server,
      'POST',
      `/api/audio-expenses/${sessionId}/confirm`,
      { token: empToken, formData: confirmForm }
    );
    assert.equal(confirmRes.status, 201);
    assert.equal(blobObjects.size, 1);
    const expenseId = confirmRes.body.expenses[0]._id;

    // 4. Admin can view the pending proof streamed from Blob
    const adminProofRes = await requestBinary(
      server,
      `/api/expenses/${expenseId}/payment-proof`,
      adminToken
    );
    assert.equal(adminProofRes.status, 200);
    assert.equal(adminProofRes.body.equals(pngHeader), true);

    // 5. Admin approves expense -> proof Blob is automatically deleted
    const approveRes = await requestJson(server, 'PATCH', `/api/admin/expenses/${expenseId}/approve`, {
      token: adminToken,
      body: { note: 'Verified GPay screenshot' }
    });
    assert.equal(approveRes.status, 200);
    assert.equal(blobObjects.size, 0);
    assert.equal(store.expenses[0].proofFilename, '');
    assert.ok(store.expenses[0].proofRemovedAt);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
```

### `vercel.json`

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "version": 2,
  "buildCommand": "npm run build:client",
  "outputDirectory": "client/dist",
  "functions": {
    "api/index.js": {
      "maxDuration": 60
    }
  },
  "rewrites": [
    {
      "source": "/api/(.*)",
      "destination": "/api/index.js"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

