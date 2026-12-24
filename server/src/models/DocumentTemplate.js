import mongoose from 'mongoose';

const fieldMappingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      trim: true
    },
    label: {
      type: String,
      default: '',
      trim: true
    },
    page: {
      type: Number,
      default: 0,
      min: 0
    },
    x: {
      type: Number,
      default: 40
    },
    y: {
      type: Number,
      default: 700
    },
    fontSize: {
      type: Number,
      default: 10,
      min: 6,
      max: 48
    },
    maxWidth: {
      type: Number,
      default: 260,
      min: 0
    },
    align: {
      type: String,
      enum: ['left', 'center', 'right'],
      default: 'left'
    },
    bold: {
      type: Boolean,
      default: false
    }
  },
  { _id: false }
);

const templateAuditSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['uploaded', 'updated', 'activated', 'deactivated', 'replaced', 'deleted'],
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
      default: 'admin'
    },
    note: {
      type: String,
      default: ''
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const documentTemplateSchema = new mongoose.Schema(
  {
    templateType: {
      type: String,
      enum: ['quotation', 'invoice'],
      required: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true
    },
    version: {
      type: Number,
      required: true,
      default: 1,
      min: 1
    },
    format: {
      type: String,
      enum: ['pdf', 'docx', 'html', 'image'],
      required: true
    },
    originalFilename: {
      type: String,
      required: true,
      trim: true
    },
    storageKey: {
      type: String,
      required: true,
      trim: true
    },
    mimeType: {
      type: String,
      required: true,
      trim: true
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 1
    },
    isActive: {
      type: Boolean,
      default: false,
      index: true
    },
    placeholders: {
      type: [String],
      default: []
    },
    fieldMappings: {
      type: [fieldMappingSchema],
      default: []
    },
    hasAcroForm: {
      type: Boolean,
      default: false
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    },
    auditHistory: {
      type: [templateAuditSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

documentTemplateSchema.index({ templateType: 1, code: 1, version: 1 }, { unique: true });

export const DocumentTemplate =
  mongoose.models.DocumentTemplate || mongoose.model('DocumentTemplate', documentTemplateSchema);
