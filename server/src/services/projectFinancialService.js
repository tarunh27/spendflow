import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Quotation } from '../models/Quotation.js';
import { Invoice } from '../models/Invoice.js';
import { Payment } from '../models/Payment.js';
import { Expense } from '../models/Expense.js';
import { roundMoney } from './financialCalcService.js';

/**
 * Computes a comprehensive, strictly separated financial overview for a project.
 * IMPORTANT: Never conflates (quotation value - expenses) as confirmed profit.
 * Quotation pipeline, invoiced revenue, collected payments, and expenses remain distinct.
 */
export async function calculateProjectFinancialOverview(
  projectId,
  {
    ProjectModel = Project,
    QuotationModel = Quotation,
    InvoiceModel = Invoice,
    PaymentModel = Payment,
    ExpenseModel = Expense
  } = {}
) {
  let projectQuery = ProjectModel.findById(projectId);
  if (projectQuery && typeof projectQuery.populate === 'function') {
    projectQuery = projectQuery
      .populate('customerId', 'name code email')
      .populate('assignedEmployees', 'name email department');
  }
  const project = await projectQuery;
  if (!project) return null;

  const pid = project._id || project.id;

  const [quotations, invoices, payments, expenses] = await Promise.all([
    QuotationModel.find({ projectId: pid, isDeleted: false }),
    InvoiceModel.find({ projectId: pid, isDeleted: false }),
    PaymentModel.find({ projectId: pid, isDeleted: false }),
    ExpenseModel.find({ projectId: pid, isDeleted: false })
  ]);

  // Quotation value (approved / sent / accepted kept distinct from draft/rejected/expired)
  const confirmedQuotationStatuses = new Set(['approved', 'sent', 'accepted']);
  const quotationValueConfirmed = roundMoney(
    quotations
      .filter((q) => confirmedQuotationStatuses.has(q.status))
      .reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0)
  );
  const quotationValueAccepted = roundMoney(
    quotations
      .filter((q) => q.status === 'accepted')
      .reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0)
  );
  const quotationValueAllActive = roundMoney(
    quotations
      .filter((q) => !['rejected', 'expired'].includes(q.status))
      .reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0)
  );

  // Invoiced revenue (only issued / partially_paid / paid / overdue)
  const issuedInvoiceStatuses = new Set(['issued', 'partially_paid', 'paid', 'overdue']);
  const invoicedValue = roundMoney(
    invoices
      .filter((inv) => issuedInvoiceStatuses.has(inv.status))
      .reduce((sum, inv) => sum + (Number(inv.grandTotal) || 0), 0)
  );
  const outstandingInvoiceBalance = roundMoney(
    invoices
      .filter((inv) => issuedInvoiceStatuses.has(inv.status))
      .reduce((sum, inv) => sum + (Number(inv.outstandingAmount) || 0), 0)
  );

  // Actual collected cash (from Payment records)
  const paymentsReceived = roundMoney(
    payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );

  // Expenses breakdown (strictly separate from revenue)
  let approvedExpenses = 0;
  let pendingExpenses = 0;
  let rejectedExpenses = 0;
  const categoryMap = new Map();

  for (const exp of expenses) {
    const amount = Number(exp.amount) || 0;
    if (exp.status === 'approved') approvedExpenses += amount;
    else if (exp.status === 'pending') pendingExpenses += amount;
    else if (exp.status === 'rejected') rejectedExpenses += amount;

    if (exp.status !== 'rejected') {
      const cat = exp.category || 'Uncategorized';
      const entry = categoryMap.get(cat) || { category: cat, approved: 0, pending: 0, total: 0, count: 0 };
      if (exp.status === 'approved') entry.approved += amount;
      if (exp.status === 'pending') entry.pending += amount;
      entry.total += amount;
      entry.count += 1;
      categoryMap.set(cat, entry);
    }
  }

  approvedExpenses = roundMoney(approvedExpenses);
  pendingExpenses = roundMoney(pendingExpenses);
  rejectedExpenses = roundMoney(rejectedExpenses);
  const totalRecordedExpenses = roundMoney(approvedExpenses + pendingExpenses);
  const budget = roundMoney(Number(project.budget) || 0);
  const remainingBudget = roundMoney(budget - approvedExpenses);
  const availableBudgetAfterPending = roundMoney(budget - approvedExpenses - pendingExpenses);

  const categoryBreakdown = [...categoryMap.values()]
    .map((entry) => ({
      category: entry.category,
      approved: roundMoney(entry.approved),
      pending: roundMoney(entry.pending),
      total: roundMoney(entry.total),
      count: entry.count
    }))
    .sort((a, b) => b.total - a.total);

  return {
    project: {
      _id: String(pid),
      name: project.name,
      code: project.code,
      status: project.status,
      customer: project.customerId || null,
      assignedEmployees: project.assignedEmployees || [],
      budget
    },
    metrics: {
      // Strictly separated financial figures
      quotationValueConfirmed,
      quotationValueAccepted,
      quotationValueAllActive,
      quotationsCount: quotations.length,
      invoicedValue,
      outstandingInvoiceBalance,
      invoicesCount: invoices.length,
      paymentsReceived,
      paymentsCount: payments.length,
      totalRecordedExpenses,
      pendingExpenses,
      approvedExpenses,
      rejectedExpenses,
      expensesCount: expenses.length,
      remainingBudget,
      availableBudgetAfterPending
    },
    accountingNote:
      'Quotation value, invoiced revenue, collected payments, and project expenses are reported separately. Quotation minus expenses is not treated as confirmed profit.',
    categoryBreakdown,
    quotations: quotations.map((q) => ({
      _id: String(q._id || q.id),
      quotationNumber: q.quotationNumber,
      status: q.status,
      grandTotal: q.grandTotal,
      currency: q.currency,
      quotationDate: q.quotationDate,
      hasDocument: Boolean(q.generatedDoc?.storageKey)
    })),
    invoices: invoices.map((inv) => ({
      _id: String(inv._id || inv.id),
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      grandTotal: inv.grandTotal,
      amountReceived: inv.amountReceived,
      outstandingAmount: inv.outstandingAmount,
      currency: inv.currency,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      hasDocument: Boolean(inv.generatedDoc?.storageKey)
    })),
    expenses: expenses.map((e) => ({
      _id: String(e._id || e.id),
      description: e.description || e.name,
      category: e.category,
      amount: e.amount,
      currency: e.currency,
      expenseDate: e.expenseDate,
      status: e.status,
      paymentType: e.paymentType,
      customerId: e.customerId ? String(e.customerId?._id || e.customerId) : null,
      quotationId: e.quotationId ? String(e.quotationId?._id || e.quotationId) : null,
      invoiceId: e.invoiceId ? String(e.invoiceId?._id || e.invoiceId) : null,
      hasProof: Boolean(e.proofFilename),
      proofRemovedAt: e.proofRemovedAt || null
    }))
  };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}
