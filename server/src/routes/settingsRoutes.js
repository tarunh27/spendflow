import express from 'express';
import { CompanySettings } from '../models/CompanySettings.js';

export function createSettingsRouter({
  CompanySettingsModel = CompanySettings,
  requireAuth,
  requireRole
}) {
  const router = express.Router();
  router.use(requireAuth);

  async function getOrCreateSettings() {
    let doc = await CompanySettingsModel.findOne({ key: 'default' });
    if (!doc) {
      doc = await CompanySettingsModel.create({ key: 'default' });
    }
    return doc;
  }

  // Employees can read basic support email / business name; admins get full settings
  router.get('/', async (req, res, next) => {
    try {
      const settings = await getOrCreateSettings();
      if (req.user.role !== 'admin' && req.user.role !== 'accounts') {
        return res.status(200).json({
          ok: true,
          settings: {
            businessName: settings.businessName,
            defaultCurrency: settings.defaultCurrency,
            supportEmail: settings.whatsappProfile?.supportEmail || ''
          }
        });
      }
      return res.status(200).json({ ok: true, settings });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/', requireRole('admin'), async (req, res, next) => {
    try {
      const settings = await getOrCreateSettings();
      const body = req.body || {};

      if (typeof body.businessName === 'string' && body.businessName.trim()) {
        settings.businessName = body.businessName.trim().slice(0, 150);
      }
      if (typeof body.defaultCurrency === 'string' && body.defaultCurrency.trim()) {
        settings.defaultCurrency = body.defaultCurrency.trim().toUpperCase().slice(0, 10);
      }
      if (['Project manager, then accounts', 'Administrator only'].includes(body.defaultExpenseApproval)) {
        settings.defaultExpenseApproval = body.defaultExpenseApproval;
      }
      if (body.receiptAmountCheckEnabled !== undefined) {
        settings.receiptAmountCheckEnabled = Boolean(body.receiptAmountCheckEnabled);
      }
      if (body.receiptThresholdAmount !== undefined) {
        const thresh = Number(body.receiptThresholdAmount);
        if (Number.isFinite(thresh) && thresh >= 0) {
          settings.receiptThresholdAmount = thresh;
        }
      }
      if (body.emailProviderConfigured !== undefined) {
        settings.emailProviderConfigured = Boolean(body.emailProviderConfigured);
      }

      if (body.paymentProviders && typeof body.paymentProviders === 'object') {
        settings.paymentProviders = {
          razorpayConnected:
            body.paymentProviders.razorpayConnected !== undefined
              ? Boolean(body.paymentProviders.razorpayConnected)
              : settings.paymentProviders?.razorpayConnected || false,
          phonePeConnected:
            body.paymentProviders.phonePeConnected !== undefined
              ? Boolean(body.paymentProviders.phonePeConnected)
              : settings.paymentProviders?.phonePeConnected || false
        };
      }

      if (body.automations && typeof body.automations === 'object') {
        settings.automations = {
          invoiceDueReminder:
            body.automations.invoiceDueReminder !== undefined
              ? Boolean(body.automations.invoiceDueReminder)
              : settings.automations?.invoiceDueReminder ?? true,
          overduePaymentFollowUp:
            body.automations.overduePaymentFollowUp !== undefined
              ? Boolean(body.automations.overduePaymentFollowUp)
              : settings.automations?.overduePaymentFollowUp ?? true,
          quoteResponseCheck:
            body.automations.quoteResponseCheck !== undefined
              ? Boolean(body.automations.quoteResponseCheck)
              : settings.automations?.quoteResponseCheck ?? true,
          projectMilestoneUpdate:
            body.automations.projectMilestoneUpdate !== undefined
              ? Boolean(body.automations.projectMilestoneUpdate)
              : settings.automations?.projectMilestoneUpdate ?? false
        };
      }

      if (body.whatsappProfile && typeof body.whatsappProfile === 'object') {
        const wp = body.whatsappProfile;
        settings.whatsappProfile = {
          registeredCompanyName:
            typeof wp.registeredCompanyName === 'string'
              ? wp.registeredCompanyName.trim().slice(0, 150)
              : settings.whatsappProfile?.registeredCompanyName || '',
          displayName:
            typeof wp.displayName === 'string'
              ? wp.displayName.trim().slice(0, 150)
              : settings.whatsappProfile?.displayName || '',
          website:
            typeof wp.website === 'string'
              ? wp.website.trim().slice(0, 200)
              : settings.whatsappProfile?.website || '',
          supportEmail:
            typeof wp.supportEmail === 'string'
              ? wp.supportEmail.trim().slice(0, 150)
              : settings.whatsappProfile?.supportEmail || '',
          businessPhone:
            typeof wp.businessPhone === 'string'
              ? wp.businessPhone.trim().slice(0, 40)
              : settings.whatsappProfile?.businessPhone || '',
          gstin:
            typeof wp.gstin === 'string'
              ? wp.gstin.trim().toUpperCase().slice(0, 15)
              : settings.whatsappProfile?.gstin || '',
          businessAddress:
            typeof wp.businessAddress === 'string'
              ? wp.businessAddress.trim().slice(0, 300)
              : settings.whatsappProfile?.businessAddress || '',
          metaPortfolioId:
            typeof wp.metaPortfolioId === 'string'
              ? wp.metaPortfolioId.trim().slice(0, 100)
              : settings.whatsappProfile?.metaPortfolioId || '',
          wabaId:
            typeof wp.wabaId === 'string'
              ? wp.wabaId.trim().slice(0, 100)
              : settings.whatsappProfile?.wabaId || '',
          connected: Boolean(
            (typeof wp.metaPortfolioId === 'string' ? wp.metaPortfolioId.trim() : settings.whatsappProfile?.metaPortfolioId) &&
            (typeof wp.wabaId === 'string' ? wp.wabaId.trim() : settings.whatsappProfile?.wabaId)
          )
        };
      }

      settings.updatedBy = req.user.id;
      await settings.save();
      return res.status(200).json({ ok: true, settings });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/whatsapp-check', requireRole('admin'), async (_req, res, next) => {
    try {
      const settings = await getOrCreateSettings();
      const wp = settings.whatsappProfile || {};
      const ready = Boolean(wp.registeredCompanyName && wp.metaPortfolioId && wp.wabaId);
      return res.status(200).json({
        ok: true,
        connected: ready,
        message: ready
          ? 'WhatsApp Business profile and Meta IDs are saved.'
          : 'Profile saved. Add Meta Business Portfolio ID and WhatsApp Business Account ID to mark connected.'
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
