import express from 'express';
import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Expense } from '../models/Expense.js';
import { Quotation } from '../models/Quotation.js';
import { Invoice } from '../models/Invoice.js';
import { Payment } from '../models/Payment.js';
import { calculateProjectBudgetSummary } from '../services/budgetService.js';
import { calculateProjectFinancialOverview } from '../services/projectFinancialService.js';

async function resolveProjectQuery(query) {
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

/**
 * Creates project read routes for assigned employees and admins.
 */
export function createProjectRouter({
  ProjectModel = Project,
  ExpenseModel = Expense,
  QuotationModel = Quotation,
  InvoiceModel = Invoice,
  PaymentModel = Payment,
  requireAuth,
  requireRole
}) {
  const router = express.Router();
  router.use(requireAuth, requireRole('employee', 'admin'));

  router.get('/', async (req, res, next) => {
    try {
      const filter =
        req.user.role === 'admin'
          ? {}
          : { assignedEmployees: req.user.id, status: 'active' };

      const projects = await resolveProjectQuery(ProjectModel.find(filter));
      const enriched = await Promise.all(
        projects.map(async (project) => {
          const plain = typeof project.toObject === 'function' ? project.toObject() : { ...project };
          if (req.user.role !== 'admin') {
            delete plain.budget;
            delete plain.remainingBudget;
            return plain;
          }
          const summary = await calculateProjectBudgetSummary(project, { ExpenseModel });
          return { ...plain, ...summary };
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

  // Project financial overview (employees can only access assigned projects; admins access all)
  router.get('/:id/financial-overview', async (req, res, next) => {
    try {
      if (req.user.role !== 'admin') {
        return res.status(403).json({
          ok: false,
          error: 'Project financial overviews are restricted to administrators.'
        });
      }
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid project ID' });
      }
      const project = await ProjectModel.findById(req.params.id);
      if (!project) {
        return res.status(404).json({ ok: false, error: 'Project not found' });
      }
      const overview = await calculateProjectFinancialOverview(req.params.id, {
        ProjectModel,
        QuotationModel,
        InvoiceModel,
        PaymentModel,
        ExpenseModel
      });
      return res.status(200).json({ ok: true, overview });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
