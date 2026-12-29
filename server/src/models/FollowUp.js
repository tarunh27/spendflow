import mongoose from 'mongoose';

const followUpSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
      index: true
    },
    customerName: {
      type: String,
      required: true,
      trim: true
    },
    referenceType: {
      type: String,
      enum: ['invoice', 'quotation', 'project', 'general'],
      default: 'invoice'
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    referenceNumber: {
      type: String,
      default: '',
      trim: true
    },
    channel: {
      type: String,
      enum: ['WhatsApp', 'Email'],
      default: 'WhatsApp',
      required: true
    },
    subject: {
      type: String,
      default: '',
      trim: true
    },
    message: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    status: {
      type: String,
      enum: ['Due', 'Scheduled', 'Overdue', 'Draft', 'Sent'],
      default: 'Due',
      index: true
    },
    scheduledAt: {
      type: Date,
      default: Date.now
    },
    sentAt: {
      type: Date,
      default: null
    },
    createdBy: {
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

export const FollowUp = mongoose.models.FollowUp || mongoose.model('FollowUp', followUpSchema);
