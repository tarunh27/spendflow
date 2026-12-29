import mongoose from 'mongoose';

const companySettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true
    },
    businessName: {
      type: String,
      default: 'SpendFlow Company',
      trim: true
    },
    defaultCurrency: {
      type: String,
      default: 'INR',
      trim: true
    },
    defaultExpenseApproval: {
      type: String,
      enum: ['Project manager, then accounts', 'Administrator only'],
      default: 'Administrator only'
    },
    receiptAmountCheckEnabled: {
      type: Boolean,
      default: true
    },
    receiptThresholdAmount: {
      type: Number,
      default: 500,
      min: 0
    },
    whatsappProfile: {
      registeredCompanyName: { type: String, default: '', trim: true },
      displayName: { type: String, default: '', trim: true },
      website: { type: String, default: '', trim: true },
      supportEmail: { type: String, default: '', trim: true },
      businessPhone: { type: String, default: '', trim: true },
      gstin: { type: String, default: '', uppercase: true, trim: true },
      businessAddress: { type: String, default: '', trim: true },
      metaPortfolioId: { type: String, default: '', trim: true },
      wabaId: { type: String, default: '', trim: true },
      connected: { type: Boolean, default: false }
    },
    paymentProviders: {
      razorpayConnected: { type: Boolean, default: false },
      phonePeConnected: { type: Boolean, default: false }
    },
    emailProviderConfigured: {
      type: Boolean,
      default: false
    },
    automations: {
      invoiceDueReminder: { type: Boolean, default: true },
      overduePaymentFollowUp: { type: Boolean, default: true },
      quoteResponseCheck: { type: Boolean, default: true },
      projectMilestoneUpdate: { type: Boolean, default: false }
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

export const CompanySettings =
  mongoose.models.CompanySettings || mongoose.model('CompanySettings', companySettingsSchema);
