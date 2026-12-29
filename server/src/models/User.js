import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true
    },
    role: {
      type: String,
      enum: ['admin', 'accounts', 'employee'],
      default: 'employee',
      required: true
    },
    department: {
      type: String,
      required: true,
      default: 'General',
      trim: true
    },
    employeeId: {
      type: String,
      trim: true,
      uppercase: true,
      sparse: true,
      unique: true
    },
    mobileNumber: {
      type: String,
      trim: true,
      default: ''
    },
    designation: {
      type: String,
      trim: true,
      default: ''
    },
    dateOfJoining: {
      type: Date,
      default: null
    },
    employmentType: {
      type: String,
      enum: ['Full-time', 'Part-time', 'Contract'],
      default: null
    },
    reportingManager: {
      type: String,
      trim: true,
      default: ''
    },
    workspaceRole: {
      type: String,
      enum: ['Administrator', 'Accounts', 'Project manager', 'Site staff'],
      default: 'Site staff'
    },
    status: {
      type: String,
      enum: ['Active', 'Invited', 'Inactive'],
      default: 'Active'
    },
    invitedAt: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
