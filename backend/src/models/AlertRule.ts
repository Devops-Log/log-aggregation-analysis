import mongoose, { Document, Schema } from 'mongoose';
import type { LogLevel } from './Log';

export interface IAlertRule extends Document {
  name: string;
  description: string;
  applicationId?: mongoose.Types.ObjectId | null;
  severity: LogLevel;
  keyword?: string;
  thresholdCount: number;
  windowMinutes: number;
  cooldownMinutes: number;
  notifyEmail: boolean;
  notificationEmail?: string;
  isEnabled: boolean;
  lastTriggeredAt?: Date | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const alertRuleSchema = new Schema<IAlertRule>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: 'Application',
      default: null,
      index: true,
    },
    severity: {
      type: String,
      enum: ['DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL'],
      required: true,
      default: 'ERROR',
      index: true,
    },
    keyword: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    thresholdCount: {
      type: Number,
      required: true,
      min: 1,
      default: 5,
    },
    windowMinutes: {
      type: Number,
      required: true,
      min: 1,
      max: 1440,
      default: 15,
    },
    cooldownMinutes: {
      type: Number,
      required: true,
      min: 1,
      max: 1440,
      default: 30,
    },
    notifyEmail: {
      type: Boolean,
      default: false,
    },
    notificationEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    isEnabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastTriggeredAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

alertRuleSchema.index({ isEnabled: 1, applicationId: 1, severity: 1 });
alertRuleSchema.index({ createdAt: -1 });

export const AlertRule = mongoose.model<IAlertRule>(
  'AlertRule',
  alertRuleSchema
);
