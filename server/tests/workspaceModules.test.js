import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/auth.js';

function createMemoryModel(initial = []) {
  const store = initial.map((d) => ({ ...d }));

  const matchFilter = (doc, filter = {}) =>
    Object.entries(filter).every(([key, val]) => {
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
      if (Array.isArray(docVal)) return docVal.map(String).includes(String(val));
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
    async countDocuments() {
      return store.length;
    },
    async create(data) {
      const doc = wrapDoc({
        _id: data._id || new mongoose.Types.ObjectId(),
        isDeleted: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data
      });
      store.push(doc);
      return doc;
    }
  };
}

test('Workspace modules: FollowUps, CompanySettings, Reports, and Team Invite/Role APIs', async () => {
  const jwtSecret = 'test-workspace-secret-key-1234567890';
  const adminPass = 'AdminPass123!';
  const empPass = 'EmpPass123!';
  const adminId = new mongoose.Types.ObjectId();
  const empId = new mongoose.Types.ObjectId();
  const projectId = new mongoose.Types.ObjectId();

  const UserModel = createMemoryModel([
    {
      _id: adminId,
      name: 'Tarun',
      email: 'tarun@test.com',
      passwordHash: await hashPassword(adminPass),
      role: 'admin',
      workspaceRole: 'Administrator',
      status: 'Active',
      isActive: true
    },
    {
      _id: empId,
      name: 'Nithya',
      email: 'nithya@test.com',
      passwordHash: await hashPassword(empPass),
      role: 'employee',
      workspaceRole: 'Site staff',
      status: 'Active',
      isActive: true
    }
  ]);
  const ProjectModel = createMemoryModel([
    {
      _id: projectId,
      name: 'Marina Heights',
      code: 'PRJ-104',
      budget: 600000,
      assignedEmployees: [empId],
      status: 'active'
    }
  ]);
  const ExpenseModel = createMemoryModel([
    {
      _id: new mongoose.Types.ObjectId(),
      employeeId: empId,
      projectId,
      category: 'Materials',
      recordType: 'Site expense',
      amount: 120000,
      expenseDate: new Date(),
      status: 'approved',
      isDeleted: false
    },
    {
      _id: new mongoose.Types.ObjectId(),
      employeeId: empId,
      projectId,
      category: 'Electrical',
      recordType: 'Supplier bill',
      amount: 42500,
      expenseDate: new Date(),
      status: 'pending',
      isDeleted: false
    }
  ]);
  const InvoiceModel = createMemoryModel([
    {
      _id: new mongoose.Types.ObjectId(),
      invoiceNumber: 'INV-2041',
      grandTotal: 124000,
      amountReceived: 86000,
      outstandingAmount: 38000,
      status: 'partially_paid',
      isDeleted: false
    }
  ]);
  const FollowUpModel = createMemoryModel();
  const CompanySettingsModel = createMemoryModel();

  const app = createApp({
    jwtSecret,
    UserModel,
    ProjectModel,
    ExpenseModel,
    InvoiceModel,
    FollowUpModel,
    CompanySettingsModel,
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
    return { status: res.status, data: await res.json() };
  };

  try {
    const adminLogin = await req('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'tarun@test.com', password: adminPass }
    });
    const adminToken = adminLogin.data.token;

    const empLogin = await req('/api/auth/employee/login', {
      method: 'POST',
      body: { email: 'nithya@test.com', password: empPass }
    });
    const empToken = empLogin.data.token;

    // 1. Follow-ups CRUD & RBAC
    const empFu = await req('/api/followups', { token: empToken });
    assert.equal(empFu.status, 403);

    const createFu = await req('/api/followups', {
      method: 'POST',
      token: adminToken,
      body: {
        customerName: 'S. Kumar',
        referenceNumber: 'INV-2041',
        channel: 'WhatsApp',
        message: 'Reminder for INV-2041 balance'
      }
    });
    assert.equal(createFu.status, 201);
    const fuId = createFu.data.followup._id;

    const sendFu = await req(`/api/followups/${fuId}/send`, {
      method: 'PATCH',
      token: adminToken
    });
    assert.equal(sendFu.status, 200);
    assert.equal(sendFu.data.followup.status, 'Sent');

    // 2. CompanySettings & WhatsApp check
    const updateSet = await req('/api/settings', {
      method: 'PUT',
      token: adminToken,
      body: {
        businessName: 'Northline Contractors',
        receiptThresholdAmount: 750,
        whatsappProfile: {
          registeredCompanyName: 'Northline Contractors',
          displayName: 'Northline',
          supportEmail: 'accounts@northline.example',
          metaPortfolioId: 'META-123',
          wabaId: 'WABA-456'
        }
      }
    });
    assert.equal(updateSet.status, 200);
    assert.equal(updateSet.data.settings.whatsappProfile.connected, true);

    const waCheck = await req('/api/settings/whatsapp-check', {
      method: 'POST',
      token: adminToken
    });
    assert.equal(waCheck.status, 200);
    assert.equal(waCheck.data.connected, true);

    const empSet = await req('/api/settings', { token: empToken });
    assert.equal(empSet.status, 200);
    assert.equal(empSet.data.settings.supportEmail, 'accounts@northline.example');

    // 3. Reports Overview
    const rep = await req('/api/reports/overview?groupBy=Project', { token: adminToken });
    assert.equal(rep.status, 200);
    assert.equal(rep.data.kpis.approvedSpend, 120000);
    assert.equal(rep.data.kpis.supplierBillsDue, 42500);
    assert.equal(rep.data.kpis.customerCollections, 86000);
    assert.equal(rep.data.kpis.budgetRemaining, 480000);
    assert.equal(rep.data.monthlyTrend.length, 6);

    // 4. Team Invite & Role Update
    const inviteRes = await req('/api/admin/team/invite', {
      method: 'POST',
      token: adminToken,
      body: {
        email: 'mohan@test.com',
        name: 'Mohan',
        workspaceRole: 'Accounts',
        projectIds: [String(projectId)]
      }
    });
    assert.equal(inviteRes.status, 201);
    assert.equal(inviteRes.data.user.status, 'Invited');
    assert.equal(inviteRes.data.user.role, 'accounts');

    const roleUpdate = await req(`/api/admin/team/${inviteRes.data.user.id || inviteRes.data.user._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { workspaceRole: 'Project manager', status: 'Active' }
    });
    assert.equal(roleUpdate.status, 200);
    assert.equal(roleUpdate.data.user.workspaceRole, 'Project manager');
    assert.equal(roleUpdate.data.user.status, 'Active');
  } finally {
    server.close();
  }
});
