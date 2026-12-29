import express from 'express';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Expense } from '../models/Expense.js';
import { AudioSession } from '../models/AudioSession.js';
import { Quotation } from '../models/Quotation.js';
import { Invoice } from '../models/Invoice.js';
import { Payment } from '../models/Payment.js';
import {
  hashPassword,
  isValidEmail,
  normalizeEmail,
  toSafeUser
} from '../utils/auth.js';
import {
  calculateProjectBudgetSummary,
  recalculateProjectBudget
} from '../services/budgetService.js';
import { calculateProjectFinancialOverview } from '../services/projectFinancialService.js';
import { removeApprovedExpenseProof } from '../services/paymentProofCleanup.js';

async function resolveExpenses(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current
      .populate('employeeId', 'name email department')
      .populate('projectId', 'name code status budget remainingBudget')
      .populate('customerId', 'name code')
      .populate('quotationId', 'quotationNumber status')
      .populate('invoiceId', 'invoiceNumber status')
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
    current = current
      .populate('assignedEmployees', 'name email department')
      .populate('customerId', 'name code email');
  }
  if (current && typeof current.sort === 'function') {
    current = current.sort({ createdAt: -1 });
  }
  return await current;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toEmployeeRecord(user) {
  return {
    ...toSafeUser(user),
    employeeId: user.employeeId || '',
    mobileNumber: user.mobileNumber || '',
    designation: user.designation || '',
    dateOfJoining: user.dateOfJoining || null,
    employmentType: user.employmentType || '',
    reportingManager: user.reportingManager || ''
  };
}

function validateEmployeeFields(body = {}, { creating = false } = {}) {
  const fields = {};
  const textFields = {
    name: ['Full name', 2, 100],
    mobileNumber: ['Mobile number', 7, 25],
    department: ['Department', 1, 80],
    designation: ['Designation', 1, 100],
    reportingManager: ['Reporting manager', 0, 120]
  };

  for (const [key, [label, min, max]] of Object.entries(textFields)) {
    if (!creating && body[key] === undefined) continue;
    const value = typeof body[key] === 'string' ? body[key].trim() : '';
    if (value.length < min || value.length > max) {
      return { error: `${label} must be ${min ? `between ${min} and ` : 'at most '}${max} characters.` };
    }
    if (
      key === 'mobileNumber' &&
      (!/^[+()\d.\-\s]+$/.test(value) || value.replace(/\D/g, '').length < 7)
    ) {
      return { error: 'Enter a valid mobile number.' };
    }
    fields[key] = value;
  }

  if (creating || body.employeeId !== undefined) {
    const employeeId = typeof body.employeeId === 'string' ? body.employeeId.trim().toUpperCase() : '';
    if (employeeId && !/^[A-Z0-9_-]{2,30}$/.test(employeeId)) {
      return { error: 'Employee ID must be 2-30 letters, numbers, hyphens, or underscores.' };
    }
    fields.employeeId = employeeId;
  }

  if (creating || body.email !== undefined) {
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) return { error: 'A valid email address is required.' };
    fields.email = email;
  }

  if (creating || body.dateOfJoining !== undefined) {
    const dateOfJoining = body.dateOfJoining ? new Date(body.dateOfJoining) : null;
    if (!dateOfJoining || Number.isNaN(dateOfJoining.getTime())) {
      return { error: 'A valid date of joining is required.' };
    }
    fields.dateOfJoining = dateOfJoining;
  }

  if (creating || body.employmentType !== undefined) {
    if (!['Full-time', 'Part-time', 'Contract'].includes(body.employmentType)) {
      return { error: 'Employment type must be Full-time, Part-time, or Contract.' };
    }
    fields.employmentType = body.employmentType;
  }

  if (creating && body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    return { error: 'Employee status must be active or inactive.' };
  }
  if (!creating && body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') return { error: 'Employee status must be active or inactive.' };
    fields.isActive = body.isActive;
  }

  return { fields };
}

/**
 * Creates admin-only routes protected by JWT auth and admin role middleware.
 */
export function createAdminRouter({
  UserModel = User,
  ProjectModel = Project,
  ExpenseModel = Expense,
  AudioSessionModel = AudioSession,
  QuotationModel = Quotation,
  InvoiceModel = Invoice,
  PaymentModel = Payment,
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

      if (req.query.customerId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.customerId)) {
          return res.status(400).json({ ok: false, error: 'Invalid customerId filter' });
        }
        filter.customerId = req.query.customerId;
      }

      if (req.query.quotationId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.quotationId)) {
          return res.status(400).json({ ok: false, error: 'Invalid quotationId filter' });
        }
        filter.quotationId = req.query.quotationId;
      }

      if (req.query.invoiceId) {
        if (!mongoose.Types.ObjectId.isValid(req.query.invoiceId)) {
          return res.status(400).json({ ok: false, error: 'Invalid invoiceId filter' });
        }
        filter.invoiceId = req.query.invoiceId;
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
      let code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      if (!code && name) {
        const count =
          typeof ProjectModel.countDocuments === 'function'
            ? await ProjectModel.countDocuments()
            : 0;
        code = `PRJ-${100 + count + 1}`;
      }
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const budget = Number(req.body?.budget);
      const assignedEmployees = Array.isArray(req.body?.assignedEmployees)
        ? req.body.assignedEmployees.filter((id) => mongoose.Types.ObjectId.isValid(id))
        : [];
      const customerId =
        typeof req.body?.customerId === 'string' && mongoose.Types.ObjectId.isValid(req.body.customerId)
          ? req.body.customerId
          : null;

      if (!name || !code) {
        return res.status(400).json({ ok: false, error: 'Project name and code are required' });
      }
      if (!Number.isFinite(budget) || budget < 0) {
        return res.status(400).json({ ok: false, error: 'Project budget must be a non-negative number' });
      }

      const project = await ProjectModel.create({
        name,
        code,
        customerId,
        description,
        projectType: typeof req.body?.projectType === 'string' ? req.body.projectType.trim() : 'General',
        location: typeof req.body?.location === 'string' ? req.body.location.trim() : '',
        stage: typeof req.body?.stage === 'string' ? req.body.stage.trim() : 'Planning',
        managerName: typeof req.body?.managerName === 'string' ? req.body.managerName.trim() : '',
        startDate: req.body?.startDate ? new Date(req.body.startDate) : null,
        targetDate: req.body?.targetDate ? new Date(req.body.targetDate) : null,
        budgetCategories:
          typeof req.body?.budgetCategories === 'string' ? req.body.budgetCategories.trim() : '',
        notes: typeof req.body?.notes === 'string' ? req.body.notes.trim() : '',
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

  router.get('/projects/:id/financial-overview', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid project ID' });
      }
      const overview = await calculateProjectFinancialOverview(req.params.id, {
        ProjectModel,
        QuotationModel,
        InvoiceModel,
        PaymentModel,
        ExpenseModel
      });
      if (!overview) {
        return res.status(404).json({ ok: false, error: 'Project not found' });
      }
      return res.status(200).json({ ok: true, overview });
    } catch (err) {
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

  // Invite a team member with workspace role and project access
  router.post('/team/invite', async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      if (!email || !isValidEmail(email)) {
        return res.status(400).json({ ok: false, error: 'A valid work email is required.' });
      }

      const existing = await UserModel.findOne({ email });
      if (existing) {
        return res.status(409).json({ ok: false, error: 'A team member with this email already exists.' });
      }

      const workspaceRole = ['Administrator', 'Accounts', 'Project manager', 'Site staff'].includes(
        req.body?.workspaceRole
      )
        ? req.body.workspaceRole
        : 'Site staff';
      const systemRole =
        workspaceRole === 'Administrator'
          ? 'admin'
          : workspaceRole === 'Accounts'
            ? 'accounts'
            : 'employee';
      const name =
        typeof req.body?.name === 'string' && req.body.name.trim()
          ? req.body.name.trim().slice(0, 100)
          : email.split('@')[0];

      const tempPassword = `${randomBytes(8).toString('hex')}Aa1!`;
      const passwordHash = await hashPassword(tempPassword);

      const user = await UserModel.create({
        name,
        email,
        passwordHash,
        role: systemRole,
        workspaceRole,
        department:
          typeof req.body?.department === 'string' && req.body.department.trim()
            ? req.body.department.trim()
            : workspaceRole,
        status: 'Invited',
        invitedAt: new Date(),
        isActive: true
      });

      const projectIds = Array.isArray(req.body?.projectIds)
        ? req.body.projectIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
        : [];
      for (const pid of projectIds) {
        const proj = await ProjectModel.findById(pid);
        if (proj && Array.isArray(proj.assignedEmployees)) {
          if (!proj.assignedEmployees.some((e) => String(e) === String(user._id))) {
            proj.assignedEmployees.push(user._id);
            await proj.save();
          }
        }
      }

      return res.status(201).json({ ok: true, user: toSafeUser(user) });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({ ok: false, error: 'A team member with this email already exists.' });
      }
      return next(err);
    }
  });

  // Update a team member's workspace role or active status
  router.patch('/team/:id', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid user ID' });
      }
      const user = await UserModel.findById(req.params.id);
      if (!user) {
        return res.status(404).json({ ok: false, error: 'Team member not found' });
      }

      if (['Administrator', 'Accounts', 'Project manager', 'Site staff'].includes(req.body?.workspaceRole)) {
        user.workspaceRole = req.body.workspaceRole;
        user.role =
          req.body.workspaceRole === 'Administrator'
            ? 'admin'
            : req.body.workspaceRole === 'Accounts'
              ? 'accounts'
              : 'employee';
      }
      if (['Active', 'Invited', 'Inactive'].includes(req.body?.status)) {
        user.status = req.body.status;
        user.isActive = req.body.status !== 'Inactive';
      }
      await user.save();
      return res.status(200).json({ ok: true, user: toSafeUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/users', async (req, res, next) => {
        try {
          const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
          const email = normalizeEmail(req.body?.email);
          const password = typeof req.body?.password === 'string' ? req.body.password : '';
          const role = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
          const department =
            typeof req.body?.department === 'string' && req.body.department.trim()
              ? req.body.department.trim()
              : 'General';

          if (name.length < 2 || name.length > 100 || !isValidEmail(email)) {
            return res.status(400).json({
              ok: false,
              error: 'A name between 2 and 100 characters and a valid email address are required.'
            });
          }
          if (password.length < 8 || password.length > 128) {
            return res.status(400).json({
              ok: false,
              error: 'Password must be between 8 and 128 characters.'
            });
          }
          if (!['admin', 'accounts', 'employee'].includes(role)) {
            return res.status(400).json({
              ok: false,
              error: 'Role must be admin, accounts, or employee.'
            });
          }
          if (department.length > 80) {
            return res.status(400).json({ ok: false, error: 'Department must be 80 characters or fewer.' });
          }
          if (await UserModel.findOne({ email })) {
            return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
          }

          const user = await UserModel.create({
            name,
            email,
            passwordHash: await hashPassword(password),
            role,
            department,
            isActive: true
          });
          return res.status(201).json({ ok: true, user: toSafeUser(user) });
        } catch (err) {
          if (err?.code === 11000) {
            return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
          }
          return next(err);
        }
      });

  router.patch('/users/:id', async (req, res, next) => {
        try {
          const { id } = req.params;
          if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ ok: false, error: 'Invalid user ID.' });
          }
          const user = await UserModel.findById(id);
          if (!user) {
            return res.status(404).json({ ok: false, error: 'User not found.' });
          }

          const nextRole =
            req.body?.role === undefined ? user.role : String(req.body.role).trim();
          const nextActive =
            req.body?.isActive === undefined ? user.isActive !== false : req.body.isActive === true;
          if (!['admin', 'accounts', 'employee'].includes(nextRole)) {
            return res.status(400).json({
              ok: false,
              error: 'Role must be admin, accounts, or employee.'
            });
          }
          if (
            String(user._id || user.id) === String(req.user.id) &&
            (nextRole !== 'admin' || !nextActive)
          ) {
            return res.status(400).json({
              ok: false,
              error: 'You cannot remove your own active administrator access.'
            });
          }
          if (user.role === 'admin' && user.isActive !== false && (nextRole !== 'admin' || !nextActive)) {
            const activeAdmins = (await UserModel.find({ role: 'admin', isActive: true })) || [];
            if (activeAdmins.length <= 1) {
              return res.status(409).json({
                ok: false,
                error: 'The last active administrator cannot be demoted or deactivated.'
              });
            }
          }
          if (typeof req.body?.name === 'string') {
            const name = req.body.name.trim();
            if (name.length < 2 || name.length > 100) {
              return res.status(400).json({
                ok: false,
                error: 'Name must be between 2 and 100 characters.'
              });
            }
            user.name = name;
          }
          if (req.body?.email !== undefined) {
            const email = normalizeEmail(req.body.email);
            if (!isValidEmail(email)) {
              return res.status(400).json({ ok: false, error: 'A valid email address is required.' });
            }
            const existing = await UserModel.findOne({ email });
            if (existing && String(existing._id || existing.id) !== String(user._id || user.id)) {
              return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
            }
            user.email = email;
          }
          if (req.body?.department !== undefined) {
            if (typeof req.body.department !== 'string' || req.body.department.trim().length > 80) {
              return res.status(400).json({ ok: false, error: 'Department must be 80 characters or fewer.' });
            }
            user.department = req.body.department.trim() || 'General';
          }
          if (req.body?.password !== undefined) {
            if (
              typeof req.body.password !== 'string' ||
              req.body.password.length < 8 ||
              req.body.password.length > 128
            ) {
              return res.status(400).json({
                ok: false,
                error: 'Password must be between 8 and 128 characters.'
              });
            }
            user.passwordHash = await hashPassword(req.body.password);
          }
          user.role = nextRole;
          user.isActive = nextActive;
          await user.save();
          return res.status(200).json({ ok: true, user: toSafeUser(user) });
        } catch (err) {
          if (err?.code === 11000) {
            return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
          }
          return next(err);
        }
  });

  router.get('/employees', async (req, res, next) => {
    try {
      const filter = { role: 'employee' };
      const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
      if (search) {
        const pattern = new RegExp(escapeRegex(search), 'i');
        filter.$or = [{ name: pattern }, { email: pattern }, { employeeId: pattern }];
      }
      if (typeof req.query.department === 'string' && req.query.department.trim()) {
        filter.department = req.query.department.trim();
      }
      if (typeof req.query.designation === 'string' && req.query.designation.trim()) {
        filter.designation = req.query.designation.trim();
      }
      if (req.query.status === 'active') filter.isActive = { $ne: false };
      if (req.query.status === 'inactive') filter.isActive = false;
      if (['Full-time', 'Part-time', 'Contract'].includes(req.query.employmentType)) {
        filter.employmentType = req.query.employmentType;
      }

      const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
      const sortField = req.query.sort === 'dateOfJoining' ? 'dateOfJoining' : 'name';
      const sortDirection = req.query.direction === 'desc' ? -1 : 1;
      const query = UserModel.find(filter);
      let employees;
      let total;

      if (Array.isArray(query) || typeof query?.sort !== 'function') {
        const allUsers = await query;
        const matching = allUsers.filter((user) => {
          if (user.role !== 'employee') return false;
          if (filter.isActive === false && user.isActive !== false) return false;
          if (filter.isActive?.$ne === false && user.isActive === false) return false;
          if (filter.department && user.department !== filter.department) return false;
          if (filter.designation && user.designation !== filter.designation) return false;
          if (filter.employmentType && user.employmentType !== filter.employmentType) return false;
          return !search || [user.name, user.email, user.employeeId].some((value) =>
            String(value || '').toLowerCase().includes(search.toLowerCase())
          );
        });
        matching.sort((left, right) => {
          const a = sortField === 'dateOfJoining'
            ? new Date(left.dateOfJoining || 0).getTime()
            : String(left[sortField] || '').toLowerCase();
          const b = sortField === 'dateOfJoining'
            ? new Date(right.dateOfJoining || 0).getTime()
            : String(right[sortField] || '').toLowerCase();
          return (a < b ? -1 : a > b ? 1 : 0) * sortDirection;
        });
        total = matching.length;
        employees = matching.slice((page - 1) * limit, page * limit);
      } else {
        employees = await query.sort({ [sortField]: sortDirection }).skip((page - 1) * limit).limit(limit);
        total = typeof UserModel.countDocuments === 'function'
          ? await UserModel.countDocuments(filter)
          : employees.length;
      }

      return res.status(200).json({
        ok: true,
        employees: employees.map(toEmployeeRecord),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/employees', async (req, res, next) => {
    try {
      const { fields, error } = validateEmployeeFields(req.body, { creating: true });
      if (error) return res.status(400).json({ ok: false, error });

      if (await UserModel.findOne({ email: fields.email })) {
        return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
      }
      if (fields.employeeId && await UserModel.findOne({ employeeId: fields.employeeId })) {
        return res.status(409).json({ ok: false, error: 'An employee with this ID already exists.' });
      }

      const temporaryPassword =
        typeof req.body?.temporaryPassword === 'string' && req.body.temporaryPassword
          ? req.body.temporaryPassword
          : randomBytes(18).toString('hex');
      if (temporaryPassword.length < 8 || temporaryPassword.length > 128) {
        return res.status(400).json({ ok: false, error: 'Temporary password must be between 8 and 128 characters.' });
      }
      if (!fields.employeeId) fields.employeeId = `EMP-${randomBytes(6).toString('hex').toUpperCase()}`;

      const employee = await UserModel.create({
        ...fields,
        passwordHash: await hashPassword(temporaryPassword),
        role: 'employee',
        isActive: req.body?.isActive === false ? false : true
      });
      return res.status(201).json({
        ok: true,
        employee: toEmployeeRecord(employee),
        temporaryPassword
      });
    } catch (err) {
      if (err?.code === 11000) {
        const key = err.keyPattern?.employeeId ? 'employee ID' : 'email';
        return res.status(409).json({ ok: false, error: `An employee with this ${key} already exists.` });
      }
      return next(err);
    }
  });

  router.get('/employees/:id', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid employee ID.' });
      }
      const employee = await UserModel.findOne({ _id: req.params.id, role: 'employee' });
      if (!employee) return res.status(404).json({ ok: false, error: 'Employee not found.' });

      const expenses = await ExpenseModel.find({ employeeId: employee._id, isDeleted: false });
      const expenseSummary = expenses.reduce((summary, expense) => {
        summary.totalCount += 1;
        summary.totalAmount += Number(expense.amount) || 0;
        if (expense.status === 'pending') summary.pendingCount += 1;
        if (expense.status === 'approved') summary.approvedCount += 1;
        return summary;
      }, { totalCount: 0, pendingCount: 0, approvedCount: 0, totalAmount: 0 });

      return res.status(200).json({
        ok: true,
        employee: toEmployeeRecord(employee),
        expenseSummary
      });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/employees/:id', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid employee ID.' });
      }
      const employee = await UserModel.findById(req.params.id);
      if (!employee || employee.role !== 'employee') {
        return res.status(404).json({ ok: false, error: 'Employee not found.' });
      }

      const { fields, error } = validateEmployeeFields(req.body);
      if (error) return res.status(400).json({ ok: false, error });
      if (fields.employeeId === '') {
        fields.employeeId = employee.employeeId || `EMP-${randomBytes(6).toString('hex').toUpperCase()}`;
      }
      if (fields.email !== undefined) {
        const existingEmail = await UserModel.findOne({ email: fields.email });
        if (existingEmail && String(existingEmail._id) !== String(employee._id)) {
          return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
        }
      }
      if (fields.employeeId) {
        const existingId = await UserModel.findOne({ employeeId: fields.employeeId });
        if (existingId && String(existingId._id) !== String(employee._id)) {
          return res.status(409).json({ ok: false, error: 'An employee with this ID already exists.' });
        }
      }

      Object.assign(employee, fields);
      await employee.save();
      return res.status(200).json({ ok: true, employee: toEmployeeRecord(employee) });
    } catch (err) {
      if (err?.code === 11000) {
        const key = err.keyPattern?.employeeId ? 'employee ID' : 'email';
        return res.status(409).json({ ok: false, error: `An employee with this ${key} already exists.` });
      }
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
