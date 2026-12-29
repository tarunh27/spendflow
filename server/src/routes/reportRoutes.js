import express from 'express';
import mongoose from 'mongoose';
import { Expense } from '../models/Expense.js';
import { Project } from '../models/Project.js';
import { Invoice } from '../models/Invoice.js';
import { roundMoney } from '../services/financialCalcService.js';

export function createReportRouter({
  ExpenseModel = Expense,
  ProjectModel = Project,
  InvoiceModel = Invoice,
  requireAuth,
  requireRole
}) {
  const router = express.Router();
  router.use(requireAuth, requireRole('admin', 'accounts'));

  router.get('/overview', async (req, res, next) => {
    try {
      const expFilter = { isDeleted: false };
      if (req.query.projectId && req.query.projectId !== 'all') {
        if (!mongoose.Types.ObjectId.isValid(req.query.projectId)) {
          return res.status(400).json({ ok: false, error: 'Invalid projectId filter' });
        }
        expFilter.projectId = req.query.projectId;
      }
      if (req.query.employeeId && req.query.employeeId !== 'all') {
        if (!mongoose.Types.ObjectId.isValid(req.query.employeeId)) {
          return res.status(400).json({ ok: false, error: 'Invalid employeeId filter' });
        }
        expFilter.employeeId = req.query.employeeId;
      }
      if (req.query.category && req.query.category !== 'all') {
        expFilter.category = req.query.category;
      }
      if (req.query.startDate || req.query.endDate) {
        expFilter.expenseDate = {};
        if (req.query.startDate) {
          const s = new Date(req.query.startDate);
          if (!Number.isNaN(s.getTime())) expFilter.expenseDate.$gte = s;
        }
        if (req.query.endDate) {
          const e = new Date(req.query.endDate);
          if (!Number.isNaN(e.getTime())) {
            e.setHours(23, 59, 59, 999);
            expFilter.expenseDate.$lte = e;
          }
        }
      }

      let expQuery = ExpenseModel.find(expFilter);
      if (expQuery && typeof expQuery.populate === 'function') {
        expQuery = expQuery
          .populate('projectId', 'name code budget')
          .populate('employeeId', 'name email');
      }

      const [expenses, projects, invoices] = await Promise.all([
        expQuery,
        ProjectModel.find({}),
        InvoiceModel.find({ isDeleted: false })
      ]);

      const approvedExpenses = expenses.filter((e) => e.status === 'approved');
      const approvedSpend = roundMoney(
        approvedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)
      );
      const supplierBillsDue = roundMoney(
        expenses
          .filter((e) => e.status === 'pending' && e.recordType === 'Supplier bill')
          .reduce((sum, e) => sum + (Number(e.amount) || 0), 0)
      );

      const nonCancelledInvoices = invoices.filter((i) => i.status !== 'cancelled');
      const customerCollections = roundMoney(
        nonCancelledInvoices.reduce((sum, i) => sum + (Number(i.amountReceived) || 0), 0)
      );
      const totalBudget = roundMoney(
        projects.reduce((sum, p) => sum + (Number(p.budget) || 0), 0)
      );
      const budgetRemaining = roundMoney(totalBudget - approvedSpend);

      // Spend by category
      const catMap = new Map();
      for (const e of approvedExpenses) {
        const key = e.category || 'Other';
        catMap.set(key, roundMoney((catMap.get(key) || 0) + (Number(e.amount) || 0)));
      }
      const categoryBreakdown = [...catMap.entries()]
        .map(([category, amount]) => ({
          category,
          amount,
          percent: approvedSpend > 0 ? Math.round((amount / approvedSpend) * 100) : 0
        }))
        .sort((a, b) => b.amount - a.amount);

      // 6-month trend
      const now = new Date();
      const monthlyTrend = [];
      for (let i = 5; i >= 0; i -= 1) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const year = d.getFullYear();
        const month = d.getMonth();
        const label = d.toLocaleDateString('en-IN', { month: 'short' });
        let supplierAmount = 0;
        let siteAmount = 0;
        for (const e of approvedExpenses) {
          const ed = new Date(e.expenseDate || e.createdAt);
          if (ed.getFullYear() === year && ed.getMonth() === month) {
            if (e.recordType === 'Supplier bill') supplierAmount += Number(e.amount) || 0;
            else siteAmount += Number(e.amount) || 0;
          }
        }
        monthlyTrend.push({
          label,
          supplierAmount: roundMoney(supplierAmount),
          siteAmount: roundMoney(siteAmount),
          total: roundMoney(supplierAmount + siteAmount)
        });
      }

      // Project budget vs actual
      const projectComparison = projects.map((p) => {
        const pid = String(p._id || p.id);
        const spent = roundMoney(
          approvedExpenses
            .filter((e) => String(e.projectId?._id || e.projectId) === pid)
            .reduce((s, e) => s + (Number(e.amount) || 0), 0)
        );
        const budget = roundMoney(Number(p.budget) || 0);
        return {
          _id: pid,
          name: p.name,
          code: p.code,
          budget,
          spent,
          remaining: roundMoney(budget - spent),
          percentUsed: budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0
        };
      });

      // Group breakdown if requested
      const groupBy = String(req.query.groupBy || 'Project');
      const groupedMap = new Map();
      for (const e of expenses) {
        let key = 'Other';
        if (groupBy === 'Project') key = e.projectId?.name || 'Unassigned';
        else if (groupBy === 'Day') key = new Date(e.expenseDate || e.createdAt).toISOString().slice(0, 10);
        else if (groupBy === 'Category / product') key = e.category || 'Other';
        else if (groupBy === 'Submitted by') key = e.employeeId?.name || 'Unknown';
        const cur = groupedMap.get(key) || { label: key, count: 0, total: 0, approved: 0, pending: 0 };
        const amt = Number(e.amount) || 0;
        cur.count += 1;
        cur.total = roundMoney(cur.total + amt);
        if (e.status === 'approved') cur.approved = roundMoney(cur.approved + amt);
        if (e.status === 'pending') cur.pending = roundMoney(cur.pending + amt);
        groupedMap.set(key, cur);
      }

      return res.status(200).json({
        ok: true,
        kpis: {
          approvedSpend,
          supplierBillsDue,
          customerCollections,
          budgetRemaining,
          totalBudget,
          matchedCount: expenses.length
        },
        categoryBreakdown,
        monthlyTrend,
        projectComparison,
        groupedRows: [...groupedMap.values()].sort((a, b) => b.total - a.total)
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
