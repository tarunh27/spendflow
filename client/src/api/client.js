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

export function fetchAdminUsers() {
  return apiRequest('/api/admin/users');
}

export function createAdminUser(payload) {
  return apiRequest('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateAdminUser(userId, payload) {
  return apiRequest(`/api/admin/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function fetchAdminEmployees(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const qs = params.toString();
  return apiRequest(`/api/admin/employees${qs ? `?${qs}` : ''}`);
}

export function fetchAdminEmployee(employeeId) {
  return apiRequest(`/api/admin/employees/${employeeId}`);
}

export function createAdminEmployee(payload) {
  return apiRequest('/api/admin/employees', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateAdminEmployee(employeeId, payload) {
  return apiRequest(`/api/admin/employees/${employeeId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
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

// --- Project Financial Overview ---
export function fetchProjectFinancialOverview(projectId, { isAdmin = false } = {}) {
  const path = isAdmin
    ? `/api/admin/projects/${projectId}/financial-overview`
    : `/api/projects/${projectId}/financial-overview`;
  return apiRequest(path);
}

// --- Document Templates ---
export function fetchTemplatePlaceholders() {
  return apiRequest('/api/templates/placeholders');
}

export function fetchTemplates(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== 'all') params.set(k, String(v));
  });
  const qs = params.toString();
  return apiRequest(`/api/templates${qs ? `?${qs}` : ''}`);
}

export function uploadTemplate(formData) {
  return apiRequest('/api/templates', {
    method: 'POST',
    body: formData
  });
}

export function updateTemplate(templateId, payload) {
  return apiRequest(`/api/templates/${templateId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function setTemplateActiveStatus(templateId, isActive) {
  return apiRequest(`/api/templates/${templateId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive })
  });
}

export async function fetchAuthenticatedBinary(path, fallbackFilename = 'document') {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  const filename = disposition.match(/filename="([^"]+)"/i)?.[1] || fallbackFilename;
  return {
    blob: await response.blob(),
    filename,
    mimeType: response.headers.get('Content-Type') || 'application/octet-stream'
  };
}

export function fetchTemplateFile(templateId) {
  return fetchAuthenticatedBinary(`/api/templates/${templateId}/file`, `template-${templateId}`);
}

// --- Customers ---
export function fetchCustomers(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== 'all') params.set(k, v);
  });
  const qs = params.toString();
  return apiRequest(`/api/customers${qs ? `?${qs}` : ''}`);
}

export function createCustomer(payload) {
  return apiRequest('/api/customers', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateCustomer(customerId, payload) {
  return apiRequest(`/api/customers/${customerId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function deleteCustomer(customerId) {
  return apiRequest(`/api/customers/${customerId}`, {
    method: 'DELETE'
  });
}

// --- Quotations ---
export function fetchQuotations(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== 'all') params.set(k, v);
  });
  const qs = params.toString();
  return apiRequest(`/api/quotations${qs ? `?${qs}` : ''}`);
}

export function fetchQuotationDetail(quotationId) {
  return apiRequest(`/api/quotations/${quotationId}`);
}

export function extractQuotationVoice(file) {
  const formData = new FormData();
  formData.append('audio', file);
  return apiRequest('/api/quotations/extract-voice', {
    method: 'POST',
    body: formData
  });
}

export function createQuotation(payload) {
  return apiRequest('/api/quotations', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateQuotation(quotationId, payload) {
  return apiRequest(`/api/quotations/${quotationId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export function transitionQuotationStatus(quotationId, payload) {
  return apiRequest(`/api/quotations/${quotationId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function sendQuotationToCustomer(quotationId, payload) {
  return apiRequest(`/api/quotations/${quotationId}/send`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function generateQuotationDocument(quotationId, templateId = '') {
  return apiRequest(`/api/quotations/${quotationId}/generate`, {
    method: 'POST',
    body: JSON.stringify(templateId ? { templateId } : {})
  });
}

export function fetchQuotationDocument(quotationId, { inline = false } = {}) {
  return fetchAuthenticatedBinary(
    `/api/quotations/${quotationId}/document${inline ? '?inline=true' : ''}`,
    `quotation-${quotationId}.pdf`
  );
}

// --- Invoices & Payments ---
export function fetchInvoices(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== 'all') params.set(k, v);
  });
  const qs = params.toString();
  return apiRequest(`/api/invoices${qs ? `?${qs}` : ''}`);
}

export function fetchInvoiceSummary(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== 'all') params.set(k, v);
  });
  const qs = params.toString();
  return apiRequest(`/api/invoices/reports/summary${qs ? `?${qs}` : ''}`);
}

export function fetchInvoiceDetail(invoiceId) {
  return apiRequest(`/api/invoices/${invoiceId}`);
}

export function extractInvoiceVoice(file) {
  const formData = new FormData();
  formData.append('audio', file);
  return apiRequest('/api/invoices/extract-voice', {
    method: 'POST',
    body: formData
  });
}

export function convertQuotationToInvoice(quotationId, payload = {}) {
  return apiRequest(`/api/invoices/from-quotation/${quotationId}`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function createInvoice(payload) {
  return apiRequest('/api/invoices', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateInvoice(invoiceId, payload) {
  return apiRequest(`/api/invoices/${invoiceId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export function amendInvoice(invoiceId, payload) {
  return apiRequest(`/api/invoices/${invoiceId}/amend`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function transitionInvoiceStatus(invoiceId, payload) {
  return apiRequest(`/api/invoices/${invoiceId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function sendInvoiceToCustomer(invoiceId, payload) {
  return apiRequest(`/api/invoices/${invoiceId}/send`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function recordInvoicePayment(invoiceId, payload) {
  return apiRequest(`/api/invoices/${invoiceId}/payments`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchInvoicePayments(invoiceId) {
  return apiRequest(`/api/invoices/${invoiceId}/payments`);
}

export function generateInvoiceDocument(invoiceId, templateId = '') {
  return apiRequest(`/api/invoices/${invoiceId}/generate`, {
    method: 'POST',
    body: JSON.stringify(templateId ? { templateId } : {})
  });
}

export function fetchInvoiceDocument(invoiceId, { inline = false } = {}) {
  return fetchAuthenticatedBinary(
    `/api/invoices/${invoiceId}/document${inline ? '?inline=true' : ''}`,
    `invoice-${invoiceId}.pdf`
  );
}

// --- Follow-ups ---
export function fetchFollowUps(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== 'all') params.set(k, v);
  });
  const qs = params.toString();
  return apiRequest(`/api/followups${qs ? `?${qs}` : ''}`);
}

export function createFollowUp(payload) {
  return apiRequest('/api/followups', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function sendFollowUp(id, payload = {}) {
  return apiRequest(`/api/followups/${id}/send`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function deleteFollowUp(id) {
  return apiRequest(`/api/followups/${id}`, {
    method: 'DELETE'
  });
}

// --- Company Settings & Integrations ---
export function fetchCompanySettings() {
  return apiRequest('/api/settings');
}

export function updateCompanySettings(payload) {
  return apiRequest('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export function checkWhatsappConnection() {
  return apiRequest('/api/settings/whatsapp-check', {
    method: 'POST'
  });
}

// --- Reports ---
export function fetchReportsOverview(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== 'all') params.set(k, v);
  });
  const qs = params.toString();
  return apiRequest(`/api/reports/overview${qs ? `?${qs}` : ''}`);
}

// --- Team & Roles ---
export function inviteTeamMember(payload) {
  return apiRequest('/api/admin/team/invite', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateTeamMember(userId, payload) {
  return apiRequest(`/api/admin/team/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function createManualExpense(formData) {
  return apiRequest('/api/expenses', {
    method: 'POST',
    body: formData
  });
}
