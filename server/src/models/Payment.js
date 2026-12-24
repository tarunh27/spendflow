import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
      index: true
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
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true
    },
    paymentDate: {
      type: Date,
      required: true,
      index: true
    },
    paymentMethod: {
      type: String,
      enum: ['UPI / GPay', 'Cash', 'Bank Transfer', 'Card', 'Cheque', 'Other'],
      default: 'Bank Transfer',
      required: true
    },
    referenceNumber: {
      type: String,
      default: '',
      trim: true
    },
    notes: {
      type: String,
      default: '',
      trim: true
    },
    idempotencyKey: {
      type: String,
      default: null,
      trim: true
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: true
  }
);

paymentSchema.index(
  { invoiceId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
paymentSchema.index(
  { invoiceId: 1, referenceNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { referenceNumber: { $type: 'string', $gt: '' }, isDeleted: false }
  }
);

export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
