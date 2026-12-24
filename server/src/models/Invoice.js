import mongoose from 'mongoose';

const invoiceLineItemSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.01
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0
    },
    discountType: {
      type: String,
      enum: ['none', 'percent', 'fixed'],
      default: 'none'
    },
    discountValue: {
      type: Number,
      default: 0,
      min: 0
    },
    lineSubtotal: {
      type: Number,
      default: 0,
      min: 0
    },
    lineDiscount: {
      type: Number,
      default: 0,
      min: 0
    },
    lineTaxable: {
      type: Number,
      default: 0,
      min: 0
    },
    taxRate: {
      type: Number,
      default: 0,
      min: 0
    },
    lineTax: {
      type: Number,
      default: 0,
      min: 0
    },
    lineTotal: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  { _id: false }
);

const generatedDocSchema = new mongoose.Schema(
  {
    storageKey: {
      type: String,
      default: ''
    },
    filename: {
      type: String,
      default: ''
    },
    mimeType: {
      type: String,
      default: ''
    },
    format: {
      type: String,
      enum: ['pdf', 'docx', 'html', 'builtin_pdf', ''],
      default: ''
    },
    sizeBytes: {
      type: Number,
      default: 0
    },
    usedFallbackTemplate: {
      type: Boolean,
      default: false
    },
    generatedAt: {
      type: Date,
      default: null
    }
  },
  { _id: false }
);

const documentVersionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true, min: 1 },
    storageKey: { type: String, required: true },
    filename: { type: String, required: true },
    mimeType: { type: String, required: true },
    format: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    generatedAt: { type: Date, required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null }
  },
  { _id: false }
);

const deliveryRecordSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['sent'], default: 'sent' },
    recipient: { type: String, required: true, trim: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, default: '' },
    documentVersion: { type: Number, required: true },
    providerMessageId: { type: String, default: '' },
    deliveredAt: { type: Date, required: true }
  },
  { _id: false }
);

const invoiceAuditSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        'created',
        'converted_from_quotation',
        'updated',
        'submitted',
        'approved',
        'rejected',
        'sent',
        'issued',
        'payment_recorded',
        'partially_paid',
        'paid',
        'overdue',
        'cancelled',
        'amended',
        'generated',
        'deleted'
      ],
      required: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    actorRole: {
      type: String,
      enum: ['admin', 'accounts', 'employee'],
      default: 'employee'
    },
    note: {
      type: String,
      default: ''
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    quotationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quotation',
      default: null,
      index: true
    },
    amendedFromId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true
    },
    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentTemplate',
      default: null
    },
    templateVersion: {
      type: Number,
      default: null
    },
    customerSnapshot: {
      name: { type: String, default: '' },
      contactPerson: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      address: { type: String, default: '' },
      gstNumber: { type: String, default: '' }
    },
    invoiceDate: {
      type: Date,
      required: true,
      index: true
    },
    dueDate: {
      type: Date,
      default: null,
      index: true
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true
    },
    items: {
      type: [invoiceLineItemSchema],
      default: []
    },
    subtotal: {
      type: Number,
      default: 0,
      min: 0
    },
    discountType: {
      type: String,
      enum: ['none', 'percent', 'fixed'],
      default: 'none'
    },
    discountValue: {
      type: Number,
      default: 0,
      min: 0
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    taxEnabled: {
      type: Boolean,
      default: false
    },
    taxLabel: {
      type: String,
      default: 'Tax',
      trim: true
    },
    taxRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    taxAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    grandTotal: {
      type: Number,
      default: 0,
      min: 0
    },
    amountReceived: {
      type: Number,
      default: 0,
      min: 0
    },
    outstandingAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    paymentTerms: {
      type: String,
      default: '',
      trim: true
    },
    termsAndConditions: {
      type: String,
      default: '',
      trim: true
    },
    notes: {
      type: String,
      default: '',
      trim: true
    },
    status: {
      type: String,
      enum: [
        'draft',
        'pending_approval',
        'approved',
        'rejected',
        'issued',
        'partially_paid',
        'paid',
        'overdue',
        'cancelled'
      ],
      default: 'draft',
      index: true
    },
    cancellationReason: {
      type: String,
      default: '',
      trim: true
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true
    },
    submissionSource: {
      type: String,
      enum: ['manual', 'voice', 'quotation'],
      default: 'manual'
    },
    voiceTranscript: {
      type: String,
      default: ''
    },
    detectedLanguages: {
      type: [String],
      default: []
    },
    missingFields: {
      type: [String],
      default: []
    },
    generatedDoc: {
      type: generatedDocSchema,
      default: () => ({})
    },
    idempotencyKey: {
      type: String,
      default: null,
      trim: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    approvedAt: {
      type: Date,
      default: null
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    submittedAt: {
      type: Date,
      default: null
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    approvedDocumentVersion: {
      type: Number,
      default: null
    },
    documentVersions: {
      type: [documentVersionSchema],
      default: []
    },
    deliveryHistory: {
      type: [deliveryRecordSchema],
      default: []
    },
    issuedAt: {
      type: Date,
      default: null
    },
    paidAt: {
      type: Date,
      default: null
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    },
    auditHistory: {
      type: [invoiceAuditSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

invoiceSchema.index(
  { createdBy: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export const Invoice = mongoose.models.Invoice || mongoose.model('Invoice', invoiceSchema);
