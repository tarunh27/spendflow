import express from 'express';
import mongoose from 'mongoose';
import { Customer } from '../models/Customer.js';
import { isValidEmail, normalizeEmail } from '../utils/auth.js';

export function isEmployeeAssignedToCustomer(customer, userId) {
  if (!customer || !Array.isArray(customer.assignedEmployees)) return false;
  return customer.assignedEmployees.some((emp) => {
    const id = emp && typeof emp === 'object' && emp._id ? emp._id : emp;
    return String(id) === String(userId);
  });
}

async function resolveCustomerList(query) {
  let current = query;
  if (current && typeof current.populate === 'function') {
    current = current.populate('assignedEmployees', 'name email department');
  }
  if (current && typeof current.sort === 'function') {
    current = current.sort({ createdAt: -1 });
  }
  return await current;
}

export function createCustomerRouter({
  CustomerModel = Customer,
  requireAuth,
  requireRole
}) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };
      if (req.user.role === 'employee') {
        filter.assignedEmployees = req.user.id;
        filter.status = 'active';
      } else if (req.query.status && ['active', 'inactive'].includes(req.query.status)) {
        filter.status = req.query.status;
      }

      const customers = await resolveCustomerList(CustomerModel.find(filter));
      return res.status(200).json({ ok: true, customers });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid customer ID' });
      }
      let query = CustomerModel.findById(req.params.id);
      if (query && typeof query.populate === 'function') {
        query = query.populate('assignedEmployees', 'name email department');
      }
      const customer = await query;
      if (!customer || customer.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Customer not found' });
      }
      if (
        req.user.role === 'employee' &&
        !isEmployeeAssignedToCustomer(customer, req.user.id)
      ) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you are not assigned to this customer'
        });
      }
      return res.status(200).json({ ok: true, customer });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireRole('admin', 'accounts'), async (req, res, next) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const code = rawCode
        ? rawCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '-')
        : name
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 20) || `CUST-${Date.now().toString().slice(-4)}`;
      const email = req.body?.email ? normalizeEmail(req.body.email) : '';

      if (!name) {
        return res.status(400).json({ ok: false, error: 'Customer name is required' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ ok: false, error: 'Invalid customer email address' });
      }

      const assignedEmployees =
        req.user.role === 'admin' && Array.isArray(req.body?.assignedEmployees)
        ? req.body.assignedEmployees.filter((id) => mongoose.Types.ObjectId.isValid(id))
        : [];

      const customer = await CustomerModel.create({
        name: name.slice(0, 150),
        code: code.slice(0, 40),
        contactPerson:
          typeof req.body?.contactPerson === 'string' ? req.body.contactPerson.trim().slice(0, 120) : '',
        email,
        phone: typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : '',
        address: typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 400) : '',
        gstNumber:
          typeof req.body?.gstNumber === 'string' ? req.body.gstNumber.trim().toUpperCase().slice(0, 30) : '',
        notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '',
        assignedEmployees,
        status: req.body?.status === 'inactive' ? 'inactive' : 'active',
        createdBy: req.user.id
      });

      return res.status(201).json({ ok: true, customer });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({ ok: false, error: 'A customer with this code already exists' });
      }
      return next(err);
    }
  });

  router.patch('/:id', requireRole('admin', 'accounts'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid customer ID' });
      }
      const customer = await CustomerModel.findById(req.params.id);
      if (!customer || customer.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Customer not found' });
      }

      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        customer.name = req.body.name.trim().slice(0, 150);
      }
      if (typeof req.body?.contactPerson === 'string') {
        customer.contactPerson = req.body.contactPerson.trim().slice(0, 120);
      }
      if (req.body?.email !== undefined) {
        const email = req.body.email ? normalizeEmail(req.body.email) : '';
        if (email && !isValidEmail(email)) {
          return res.status(400).json({ ok: false, error: 'Invalid customer email address' });
        }
        customer.email = email;
      }
      if (typeof req.body?.phone === 'string') {
        customer.phone = req.body.phone.trim().slice(0, 40);
      }
      if (typeof req.body?.address === 'string') {
        customer.address = req.body.address.trim().slice(0, 400);
      }
      if (typeof req.body?.gstNumber === 'string') {
        customer.gstNumber = req.body.gstNumber.trim().toUpperCase().slice(0, 30);
      }
      if (typeof req.body?.notes === 'string') {
        customer.notes = req.body.notes.trim().slice(0, 500);
      }
      if (req.body?.status && ['active', 'inactive'].includes(req.body.status)) {
        customer.status = req.body.status;
      }
      if (req.user.role === 'admin' && Array.isArray(req.body?.assignedEmployees)) {
        customer.assignedEmployees = req.body.assignedEmployees.filter((id) =>
          mongoose.Types.ObjectId.isValid(id)
        );
      }

      await customer.save();
      return res.status(200).json({ ok: true, customer });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', requireRole('admin'), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid customer ID' });
      }
      const customer = await CustomerModel.findById(req.params.id);
      if (!customer || customer.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Customer not found' });
      }
      customer.isDeleted = true;
      customer.status = 'inactive';
      await customer.save();
      return res.status(200).json({ ok: true, customer });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
