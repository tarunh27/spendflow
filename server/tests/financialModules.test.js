import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import mongoose from 'mongoose';
import PizZip from 'pizzip';
import { PDFDocument } from 'pdf-lib';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/auth.js';
import {
  calculateDocumentFinancials,
  computeInvoiceBalanceState
} from '../src/services/financialCalcService.js';
import {
  generateDocumentFromTemplate,
  inspectTemplateBuffer
} from '../src/services/templateEngine.js';
import { sanitizeCommercialExtraction } from '../src/services/geminiExpenseService.js';
import { calculateProjectFinancialOverview } from '../src/services/projectFinancialService.js';
import { saveStoredDocument } from '../src/services/documentStorage.js';

function createMemoryModel(initial = []) {
  const store = initial.map((d) => ({ ...d }));

  const matchFilter = (doc, filter = {}) =>
    Object.entries(filter).every(([key, val]) => {
      if (key === '$ne') return true;
      const docVal = doc[key];
      if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof mongoose.Types.ObjectId)) {
        if ('$ne' in val) return String(docVal) !== String(val.$ne);
        if ('$in' in val) return val.$in.map(String).includes(String(docVal));
        if ('$gte' in val || '$lte' in val) {
          const ts = docVal ? new Date(docVal).getTime() : NaN;
          if ('$gte' in val && ts < new Date(val.$gte).getTime()) return false;
          if ('$lte' in val && ts > new Date(val.$lte).getTime()) return false;
          return true;
        }
      }
      if (Array.isArray(docVal)) {
        return docVal.map(String).includes(String(val));
      }
      return String(docVal) === String(val);
    });

  const wrapDoc = (raw) => {
    const doc = raw;
    doc.toObject = () => ({ ...doc });
    doc.toJSON = () => {
      const copy = { ...doc };
      delete copy.passwordHash;
      return copy;
    };
    doc.save = async () => {
      const idx = store.findIndex((item) => String(item._id) === String(doc._id));
      if (idx >= 0) store[idx] = doc;
      else store.push(doc);
      return doc;
    };
    return doc;
  };

  const makeQuery = (rows) => {
    const promise = Promise.resolve(rows);
    promise.populate = () => promise;
    promise.sort = () => promise;
    promise.session = () => promise;
    return promise;
  };

  return {
    store,
    find(filter = {}) {
      return makeQuery(store.filter((d) => matchFilter(d, filter)).map(wrapDoc));
    },
    async findById(id) {
      const found = store.find((d) => String(d._id) === String(id));
      return found ? wrapDoc(found) : null;
    },
    async findOne(filter = {}) {
      const found = store.find((d) => matchFilter(d, filter));
      return found ? wrapDoc(found) : null;
    },
    async create(data) {
      const doc = wrapDoc({
        _id: data._id || new mongoose.Types.ObjectId(),
        isDeleted: false,
        auditHistory: [],
        documentVersions: [],
        deliveryHistory: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data
      });
      store.push(doc);
      return doc;
    },
    async findByIdAndUpdate(id, update) {
      const found = store.find((d) => String(d._id) === String(id));
      if (!found) return null;
      if (update?.$set) Object.assign(found, update.$set);
      return wrapDoc(found);
    },
    async updateMany(filter, update) {
      for (const doc of store.filter((d) => matchFilter(d, filter))) {
        if (update?.$set) Object.assign(doc, update.$set);
      }
      return { acknowledged: true };
    }
  };
}

function createCounterModel() {
  const counters = new Map();
  return {
    async findOneAndUpdate({ key }, { $inc }) {
      const next = (counters.get(key) || 0) + ($inc?.seq || 1);
      counters.set(key, next);
      return { key, seq: next };
    }
  };
}

test('calculateDocumentFinancials calculates discounts, opt-in taxes, and never assumes GST', () => {
  const noTax = calculateDocumentFinancials({
    items: [
      { description: 'Website Development', quantity: 1, unitPrice: 50000 },
      { description: 'Annual Maintenance', quantity: 1, unitPrice: 15000 }
    ]
  });
  assert.equal(noTax.subtotal, 65000);
  assert.equal(noTax.taxEnabled, false);
  assert.equal(noTax.taxAmount, 0);
  assert.equal(noTax.grandTotal, 65000);

  const withGst = calculateDocumentFinancials({
    items: [
      { description: 'Website Development', quantity: 1, unitPrice: 50000 },
      { description: 'Annual Maintenance', quantity: 1, unitPrice: 15000 }
    ],
    discountType: 'fixed',
    discountValue: 5000,
    taxEnabled: true,
    taxLabel: 'GST',
    taxRate: 18
  });
  assert.equal(withGst.subtotal, 65000);
  assert.equal(withGst.discountAmount, 5000);
  assert.equal(withGst.taxAmount, 10800);
  assert.equal(withGst.grandTotal, 70800);

  assert.throws(
    () => calculateDocumentFinancials({ items: [{ description: 'Bad', quantity: 1, unitPrice: -10 }] }),
    /non-negative/
  );
  assert.throws(
    () =>
      calculateDocumentFinancials({
        items: [{ description: 'Item', quantity: 1, unitPrice: 100 }],
        discountType: 'fixed',
        discountValue: 200
      }),
    /cannot exceed/
  );
});

test('computeInvoiceBalanceState never marks invoice paid prematurely', () => {
  const partial = computeInvoiceBalanceState({
    grandTotal: 10000,
    totalReceived: 4000,
    currentStatus: 'issued'
  });
  assert.equal(partial.status, 'partially_paid');
  assert.equal(partial.outstandingAmount, 6000);

  const full = computeInvoiceBalanceState({
    grandTotal: 10000,
    totalReceived: 10000,
    currentStatus: 'partially_paid'
  });
  assert.equal(full.status, 'paid');
  assert.equal(full.outstandingAmount, 0);
});

test('sanitizeCommercialExtraction preserves explicit values and flags missing details without inventing', () => {
  const result = sanitizeCommercialExtraction(
    {
      transcript: 'Create quotation for ABC Technologies for website design',
      customer: { name: 'ABC Technologies' },
      items: [{ description: 'Website design', quantity: 1, unitPrice: 0 }],
      taxMentioned: false
    },
    { docType: 'quotation' }
  );
  assert.equal(result.taxEnabled, false);
  assert.equal(result.taxRate, 0);
  assert.equal(result.items[0].uncertain, true);
  assert.ok(result.missingFields.some((f) => f.includes('Price')));
  assert.ok(result.uncertainFlags.some((f) => f.toLowerCase().includes('tax')));
});

test('templateEngine renders HTML (escaped), DOCX, PDF overlay, and fallback builtin PDF', async () => {
  const sampleRecord = {
    quotationNumber: 'QTN-2026-0001',
    quotationDate: '2026-12-21',
    validUntil: '2027-01-20',
    currency: 'INR',
    status: 'approved',
    customerSnapshot: { name: 'ABC <Script> Corp', email: 'hi@abc.test' },
    items: [{ description: 'Web Dev', quantity: 1, unitPrice: 50000, lineDiscount: 0, taxRate: 18, lineTax: 9000, lineTotal: 59000 }],
    subtotal: 50000,
    discountAmount: 0,
    taxEnabled: true,
    taxLabel: 'GST',
    taxRate: 18,
    taxAmount: 9000,
    grandTotal: 59000
  };

  // HTML escaping check
  const htmlTpl = Buffer.from(
    '<div>{{customerName}} {{documentNumber}}{{#items}}<li>{{description}}: {{lineTotal}}</li>{{/items}}</div>'
  );
  const htmlOut = await generateDocumentFromTemplate({
    docType: 'quotation',
    record: sampleRecord,
    template: { format: 'html', mimeType: 'text/html' },
    templateBuffer: htmlTpl
  });
  const htmlText = htmlOut.buffer.toString('utf8');
  assert.ok(htmlText.includes('ABC &lt;Script&gt; Corp'));
  assert.ok(!htmlText.includes('<Script>'));
  assert.ok(htmlText.includes('Web Dev'));

  // Builtin fallback PDF check
  const fallback = await generateDocumentFromTemplate({
    docType: 'quotation',
    record: sampleRecord
  });
  assert.equal(fallback.usedFallbackTemplate, true);
  assert.equal(fallback.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

  // PDF coordinate overlay check
  const basePdf = await PDFDocument.create();
  basePdf.addPage([595, 842]);
  const baseBytes = Buffer.from(await basePdf.save());
  const pdfOut = await generateDocumentFromTemplate({
    docType: 'quotation',
    record: sampleRecord,
    template: {
      format: 'pdf',
      mimeType: 'application/pdf',
      fieldMappings: [{ key: 'documentNumber', page: 0, x: 40, y: 780, fontSize: 12, bold: true }]
    },
    templateBuffer: baseBytes
  });
  assert.equal(pdfOut.usedFallbackTemplate, false);
  assert.equal(pdfOut.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

  // Minimal DOCX placeholder inspection check
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Quote {{documentNumber}} for {{customerName}}</w:t></w:r></w:p></w:body></w:document>'
  );
  const docxBuf = zip.generate({ type: 'nodebuffer' });
  const inspected = await inspectTemplateBuffer({ buffer: docxBuf, format: 'docx' });
  assert.ok(inspected.placeholders.includes('documentNumber'));
  assert.ok(inspected.placeholders.includes('customerName'));

  const docxOut = await generateDocumentFromTemplate({
    docType: 'quotation',
    record: sampleRecord,
    template: {
      format: 'docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    },
    templateBuffer: docxBuf
  });
  assert.equal(docxOut.format, 'docx');
  assert.ok(docxOut.buffer.length > 0);
});

test('End-to-end API: Customer -> Quotation -> Generate -> Convert to Invoice -> Payments -> Project Financials', async () => {
  const jwtSecret = 'test-super-secret-key-for-spendflow-123456';
  const adminPass = 'AdminPass123!';
  const empPass = 'EmpPass123!';
  const accountsPass = 'AccountsPass123!';
  const adminId = new mongoose.Types.ObjectId();
  const empId = new mongoose.Types.ObjectId();
  const accountsId = new mongoose.Types.ObjectId();
  const projectId = new mongoose.Types.ObjectId();

  const UserModel = createMemoryModel([
    { _id: adminId, name: 'Admin', email: 'admin@test.com', passwordHash: await hashPassword(adminPass), role: 'admin', isActive: true },
    { _id: empId, name: 'Arun', email: 'arun@test.com', passwordHash: await hashPassword(empPass), role: 'employee', isActive: true },
    { _id: accountsId, name: 'Accounts', email: 'accounts@test.com', passwordHash: await hashPassword(accountsPass), role: 'accounts', isActive: true }
  ]);
  const ProjectModel = createMemoryModel([
    { _id: projectId, name: 'ABC Website', code: 'ABC-WEB', budget: 100000, assignedEmployees: [empId], status: 'active' }
  ]);
  const CustomerModel = createMemoryModel();
  const DocumentTemplateModel = createMemoryModel();
  const QuotationModel = createMemoryModel();
  const InvoiceModel = createMemoryModel();
  const PaymentModel = createMemoryModel();
  const ExpenseModel = createMemoryModel([
    { _id: new mongoose.Types.ObjectId(), employeeId: empId, projectId, category: 'Software', amount: 8000, status: 'approved', isDeleted: false },
    { _id: new mongoose.Types.ObjectId(), employeeId: empId, projectId, category: 'Travel', amount: 2000, status: 'pending', isDeleted: false }
  ]);
  const CounterModel = createCounterModel();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spendflow-doc-test-'));
  const templateStorageDir = path.join(tmpDir, 'templates');
  const generatedDocsDir = path.join(tmpDir, 'docs');
  for (const templateType of ['quotation', 'invoice']) {
    const pdf = await PDFDocument.create();
    pdf.addPage([595, 842]).drawText(`${templateType} template`);
    const buffer = Buffer.from(await pdf.save());
    const stored = await saveStoredDocument({
      kind: 'template',
      buffer,
      filename: `${templateType}-master.pdf`,
      storageDir: templateStorageDir
    });
    await DocumentTemplateModel.create({
      templateType,
      name: `${templateType} master`,
      code: `${templateType.toUpperCase()}-MASTER`,
      version: 1,
      format: 'pdf',
      isDeleted: false,
      originalFilename: `${templateType}-master.pdf`,
      storageKey: stored.storageKey,
      mimeType: 'application/pdf',
      fileSizeBytes: buffer.length,
      isActive: true,
      uploadedBy: adminId
    });
  }
  const deliveredEmails = [];
  const app = createApp({
    jwtSecret,
    UserModel,
    ProjectModel,
    CustomerModel,
    DocumentTemplateModel,
    QuotationModel,
    InvoiceModel,
    PaymentModel,
    ExpenseModel,
    CounterModel,
    templateStorageDir,
    generatedDocsDir,
    emailSender: async (email) => {
      deliveredEmails.push(email);
      return { messageId: 'test-message-id' };
    },
    getDbStatusFn: () => ({ connected: true })
  });

  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const req = async (urlPath, { method = 'GET', token, body } = {}) => {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    return { status: res.status, data: isJson ? await res.json() : await res.arrayBuffer() };
  };

  try {
    const adminLogin = await req('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@test.com', password: adminPass }
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;

    const empLogin = await req('/api/auth/employee/login', {
      method: 'POST',
      body: { email: 'arun@test.com', password: empPass }
    });
    const empToken = empLogin.data.token;
    const accountsLogin = await req('/api/auth/employee/login', {
      method: 'POST',
      body: { email: 'accounts@test.com', password: accountsPass }
    });
    assert.equal(accountsLogin.status, 200);
    const accountsToken = accountsLogin.data.token;

    // Accounts manages customers; employees cannot create them.
    const custRes = await req('/api/customers', {
      method: 'POST',
      token: accountsToken,
      body: { name: 'ABC Technologies', code: 'ABC', email: 'billing@abc.test', assignedEmployees: [String(empId)] }
    });
    assert.equal(custRes.status, 201);
    const customerId = custRes.data.customer._id;

    // Employee cannot create customers
    const empCreateCust = await req('/api/customers', {
      method: 'POST',
      token: empToken,
      body: { name: 'Unauthorized' }
    });
    assert.equal(empCreateCust.status, 403);

    const employeeQuote = await req('/api/quotations', {
      method: 'POST',
      token: empToken,
      body: { customerId, items: [{ description: 'Unauthorized', quantity: 1, unitPrice: 1 }] }
    });
    assert.equal(employeeQuote.status, 403);

    // Accounts creates quotations; server ignores client-supplied totals.
    const quoteRes = await req('/api/quotations', {
      method: 'POST',
      token: accountsToken,
      body: {
        customerId,
        projectId: String(projectId),
        items: [
          { description: 'Website Development', quantity: 1, unitPrice: 50000 },
          { description: 'Annual Maintenance', quantity: 1, unitPrice: 15000 }
        ],
        taxEnabled: true,
        taxLabel: 'GST',
        taxRate: 18,
        grandTotal: 1 // Must be ignored!
      }
    });
    assert.equal(quoteRes.status, 201);
    const quotation = quoteRes.data.quotation;
    assert.equal(quotation.grandTotal, 76700);
    assert.match(quotation.quotationNumber, /^QTN-\d{4}-\d{4}$/);

    const genQ = await req(`/api/quotations/${quotation._id}/generate`, {
      method: 'POST',
      token: accountsToken
    });
    assert.equal(genQ.status, 200, JSON.stringify(genQ.data));
    const submitQ = await req(`/api/quotations/${quotation._id}/status`, {
      method: 'PATCH',
      token: accountsToken,
      body: { status: 'pending_approval' }
    });
    assert.equal(submitQ.status, 200);

    // Accounts cannot self-approve.
    const accountsApprove = await req(`/api/quotations/${quotation._id}/status`, {
      method: 'PATCH',
      token: accountsToken,
      body: { status: 'approved' }
    });
    assert.equal(accountsApprove.status, 403);

    // Admin approves quotation
    const adminApprove = await req(`/api/quotations/${quotation._id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'approved' }
    });
    assert.equal(adminApprove.status, 200);

    const accountQuoteDownload = await req(`/api/quotations/${quotation._id}/document`, {
      token: accountsToken
    });
    assert.equal(accountQuoteDownload.status, 403);
    const dlQ = await req(`/api/quotations/${quotation._id}/document`, { token: adminToken });
    assert.equal(dlQ.status, 200);
    assert.ok(dlQ.data.byteLength > 100);

    // 3. Accounts converts the approved quotation to an invoice.
    const convRes = await req(`/api/invoices/from-quotation/${quotation._id}`, {
      method: 'POST',
      token: accountsToken,
      body: { dueDate: '2027-01-31' }
    });
    assert.equal(convRes.status, 201);
    const invoice = convRes.data.invoice;
    assert.equal(invoice.grandTotal, 76700);
    assert.equal(String(invoice.quotationId), String(quotation._id));

    const genInvoice = await req(`/api/invoices/${invoice._id}/generate`, {
      method: 'POST',
      token: accountsToken
    });
    assert.equal(genInvoice.status, 200);
    const submitInvoice = await req(`/api/invoices/${invoice._id}/status`, {
      method: 'PATCH',
      token: accountsToken,
      body: { status: 'pending_approval' }
    });
    assert.equal(submitInvoice.status, 200);
    const accountsInvoiceApprove = await req(`/api/invoices/${invoice._id}/status`, {
      method: 'PATCH',
      token: accountsToken,
      body: { status: 'approved' }
    });
    assert.equal(accountsInvoiceApprove.status, 403);
    const adminInvoiceApprove = await req(`/api/invoices/${invoice._id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'approved' }
    });
    assert.equal(adminInvoiceApprove.status, 200);

    const accountSend = await req(`/api/invoices/${invoice._id}/send`, {
      method: 'POST',
      token: accountsToken,
      body: { recipient: 'billing@abc.test', subject: 'Approved invoice', message: 'Please see attached.' }
    });
    assert.equal(accountSend.status, 403);
    const finalInvoicePdf = await req(`/api/invoices/${invoice._id}/document`, { token: adminToken });
    assert.equal(finalInvoicePdf.status, 200);
    const adminSend = await req(`/api/invoices/${invoice._id}/send`, {
      method: 'POST',
      token: adminToken,
      body: { recipient: 'billing@abc.test', subject: 'Approved invoice', message: 'Please see attached.' }
    });
    assert.equal(adminSend.status, 200);
    assert.equal(adminSend.data.invoice.status, 'issued');
    assert.equal(deliveredEmails.length, 1);
    assert.equal(deliveredEmails[0].to, 'billing@abc.test');
    assert.equal(deliveredEmails[0].attachments[0].contentType, 'application/pdf');

    // Admin cannot edit an Accounts invoice.
    const editIssued = await req(`/api/invoices/${invoice._id}`, {
      method: 'PUT',
      token: adminToken,
      body: { notes: 'tamper' }
    });
    assert.equal(editIssued.status, 403);
    const accountFinalDownload = await req(`/api/invoices/${invoice._id}/document`, {
      token: accountsToken
    });
    assert.equal(accountFinalDownload.status, 403);

    // Reject manual mark as paid
    const manualPaid = await req(`/api/invoices/${invoice._id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'paid' }
    });
    assert.equal(manualPaid.status, 400);

    // Partial payment
    const pay1 = await req(`/api/invoices/${invoice._id}/payments`, {
      method: 'POST',
      token: adminToken,
      body: { amount: 30000, paymentMethod: 'Bank Transfer', referenceNumber: 'UTR-001' }
    });
    assert.equal(pay1.status, 201);
    assert.equal(pay1.data.invoice.status, 'partially_paid');
    assert.equal(pay1.data.invoice.outstandingAmount, 46700);

    // Duplicate reference rejected
    const dupPay = await req(`/api/invoices/${invoice._id}/payments`, {
      method: 'POST',
      token: adminToken,
      body: { amount: 1000, paymentMethod: 'Bank Transfer', referenceNumber: 'UTR-001' }
    });
    assert.equal(dupPay.status, 409);

    // Overpayment rejected
    const overPay = await req(`/api/invoices/${invoice._id}/payments`, {
      method: 'POST',
      token: adminToken,
      body: { amount: 50000, paymentMethod: 'UPI / GPay', referenceNumber: 'UTR-OVER' }
    });
    assert.equal(overPay.status, 400);

    // Final payment settles invoice
    const pay2 = await req(`/api/invoices/${invoice._id}/payments`, {
      method: 'POST',
      token: adminToken,
      body: { amount: 46700, paymentMethod: 'UPI / GPay', referenceNumber: 'UTR-002' }
    });
    assert.equal(pay2.status, 201);
    assert.equal(pay2.data.invoice.status, 'paid');
    assert.equal(pay2.data.invoice.outstandingAmount, 0);

    // 4. Verify Project Financial Overview keeps metrics strictly separate
    const overview = await calculateProjectFinancialOverview(projectId, {
      ProjectModel,
      QuotationModel,
      InvoiceModel,
      PaymentModel,
      ExpenseModel
    });
    assert.equal(overview.metrics.quotationValueConfirmed, 76700);
    assert.equal(overview.metrics.invoicedValue, 76700);
    assert.equal(overview.metrics.paymentsReceived, 76700);
    assert.equal(overview.metrics.approvedExpenses, 8000);
    assert.equal(overview.metrics.pendingExpenses, 2000);
    assert.equal(overview.metrics.totalRecordedExpenses, 10000);
    assert.equal(overview.metrics.remainingBudget, 92000);
    assert.equal(overview.categoryBreakdown.length, 2);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Master Quotation PDF preservation: unchanged copy matches original, updated copy preserves layout & recalculates totals', async () => {
  const masterPath = path.resolve(
    process.cwd(),
    'uploads/templates/quotation-OFFICIAL-QUOTE-v2-1797838051301-20430d77-2d56-48b3-99fd-14206f9cc1f3.pdf'
  );
  if (!fs.existsSync(masterPath)) return;
  const masterBuffer = fs.readFileSync(masterPath);
  const masterStatBefore = fs.statSync(masterPath).mtimeMs;

  // 1. Unchanged quotation produces byte-identical PDF
  const unchangedRecord = {
    quotationNumber: 'QT-000006',
    quotationDate: '2026-12-17',
    currency: 'INR',
    status: 'approved',
    customerSnapshot: {
      name: 'Achariya college',
      gstNumber: '34AAATA6359E1ZY'
    },
    taxEnabled: true,
    taxTreatment: 'IGST',
    taxRate: 18,
    subtotal: 60000,
    taxAmount: 10800,
    grandTotal: 70800,
    items: [
      {
        description: 'Outbound Training Program designed for 18 students',
        quantity: 1,
        unitPrice: 60000,
        lineTaxable: 60000,
        taxRate: 18,
        lineTax: 10800,
        lineTotal: 70800
      }
    ]
  };
  const unchangedOut = await generateDocumentFromTemplate({
    docType: 'quotation',
    record: unchangedRecord,
    template: { format: 'pdf', mimeType: 'application/pdf', fieldMappings: [] },
    templateBuffer: masterBuffer
  });
  assert.equal(Buffer.compare(unchangedOut.buffer, masterBuffer), 0);

  // 2. Updated quotation (ABC Technologies, GSTIN 33ABCDE1234F1Z5, Corporate training for 25 students, 80,000, 18% GST)
  const calc = calculateDocumentFinancials({
    items: [{ description: 'Corporate training for 25 students', quantity: 1, unitPrice: 80000 }],
    taxEnabled: true,
    taxLabel: 'GST',
    taxRate: 18,
    taxTreatment: 'CGST_SGST',
    currency: 'INR'
  });
  assert.equal(calc.subtotal, 80000);
  assert.equal(calc.taxAmount, 14400);
  assert.equal(calc.cgstAmount, 7200);
  assert.equal(calc.sgstAmount, 7200);
  assert.equal(calc.grandTotal, 94400);
  assert.equal(calc.amountInWords, 'Indian Rupee Ninety Four Thousand Four Hundred Only');

  const updatedOut = await generateDocumentFromTemplate({
    docType: 'quotation',
    record: {
      quotationNumber: 'QT-000006',
      quotationDate: '2026-12-17',
      currency: 'INR',
      status: 'approved',
      customerSnapshot: {
        name: 'ABC Technologies',
        gstNumber: '33ABCDE1234F1Z5'
      },
      ...calc
    },
    template: { format: 'pdf', mimeType: 'application/pdf', fieldMappings: [] },
    templateBuffer: masterBuffer
  });

  const outPdf = await PDFDocument.load(updatedOut.buffer, { ignoreEncryption: true });
  assert.equal(outPdf.getPageCount(), 1);
  const { width, height } = outPdf.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.42) < 0.1);
  assert.ok(Math.abs(height - 841.69) < 0.1);

  // 3. Overflowing items fail cleanly instead of producing a damaged PDF
  const manyItems = Array.from({ length: 12 }, (_, i) => ({
    description: `Service item ${i + 1} with detailed scope`,
    quantity: 1,
    unitPrice: 1000
  }));
  const overflowCalc = calculateDocumentFinancials({ items: manyItems, taxEnabled: true, taxRate: 18 });
  await assert.rejects(
    () =>
      generateDocumentFromTemplate({
        docType: 'quotation',
        record: {
          quotationNumber: 'QT-000006',
          customerSnapshot: { name: 'ABC Technologies' },
          ...overflowCalc
        },
        template: { format: 'pdf', mimeType: 'application/pdf', fieldMappings: [] },
        templateBuffer: masterBuffer
      }),
    /exceed the single-page master template table area/
  );

  // Original master template file on disk must never be modified
  assert.equal(fs.statSync(masterPath).mtimeMs, masterStatBefore);
});
