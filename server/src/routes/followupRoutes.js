import express from 'express';
import mongoose from 'mongoose';
import { FollowUp } from '../models/FollowUp.js';

export function createFollowUpRouter({
  FollowUpModel = FollowUp,
  requireAuth,
  requireRole
}) {
  const router = express.Router();
  router.use(requireAuth, requireRole('admin', 'accounts'));

  router.get('/', async (req, res, next) => {
    try {
      const filter = { isDeleted: false };
      if (req.query.channel && ['WhatsApp', 'Email'].includes(req.query.channel)) {
        filter.channel = req.query.channel;
      }
      if (req.query.status && ['Due', 'Scheduled', 'Overdue', 'Draft', 'Sent'].includes(req.query.status)) {
        filter.status = req.query.status;
      }
      let query = FollowUpModel.find(filter);
      if (query && typeof query.sort === 'function') {
        query = query.sort({ createdAt: -1 });
      }
      const followups = await query;
      return res.status(200).json({ ok: true, followups });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const channel = ['WhatsApp', 'Email'].includes(req.body?.channel) ? req.body.channel : 'WhatsApp';
      const status = ['Due', 'Scheduled', 'Overdue', 'Draft', 'Sent'].includes(req.body?.status)
        ? req.body.status
        : 'Due';

      if (!customerName || !message) {
        return res.status(400).json({ ok: false, error: 'Customer name and message are required.' });
      }

      const followup = await FollowUpModel.create({
        customerId:
          req.body?.customerId && mongoose.Types.ObjectId.isValid(req.body.customerId)
            ? req.body.customerId
            : null,
        customerName: customerName.slice(0, 150),
        referenceType: ['invoice', 'quotation', 'project', 'general'].includes(req.body?.referenceType)
          ? req.body.referenceType
          : 'invoice',
        referenceId:
          req.body?.referenceId && mongoose.Types.ObjectId.isValid(req.body.referenceId)
            ? req.body.referenceId
            : null,
        referenceNumber:
          typeof req.body?.referenceNumber === 'string' ? req.body.referenceNumber.trim().slice(0, 60) : '',
        channel,
        subject: typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 200) : '',
        message: message.slice(0, 2000),
        description:
          typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '',
        status,
        scheduledAt: req.body?.scheduledAt ? new Date(req.body.scheduledAt) : new Date(),
        sentAt: status === 'Sent' ? new Date() : null,
        createdBy: req.user.id
      });

      return res.status(201).json({ ok: true, followup });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/send', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid follow-up ID' });
      }
      const followup = await FollowUpModel.findById(req.params.id);
      if (!followup || followup.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Follow-up not found' });
      }
      if (typeof req.body?.channel === 'string' && ['WhatsApp', 'Email'].includes(req.body.channel)) {
        followup.channel = req.body.channel;
      }
      if (typeof req.body?.subject === 'string') {
        followup.subject = req.body.subject.trim().slice(0, 200);
      }
      if (typeof req.body?.message === 'string' && req.body.message.trim()) {
        followup.message = req.body.message.trim().slice(0, 2000);
      }
      followup.status = 'Sent';
      followup.sentAt = new Date();
      await followup.save();
      return res.status(200).json({ ok: true, followup });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ ok: false, error: 'Invalid follow-up ID' });
      }
      const followup = await FollowUpModel.findById(req.params.id);
      if (!followup || followup.isDeleted) {
        return res.status(404).json({ ok: false, error: 'Follow-up not found' });
      }
      followup.isDeleted = true;
      await followup.save();
      return res.status(200).json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
