import mongoose, { Document, Schema } from 'mongoose';
import type { LogLevel } from './Log';

export type AlertEventStatus = 'open' | 'acknowledged' | 'resolved';

export interface IAlertEvent extends Document {
  ruleId: mongoose.Types.ObjectId;
  ruleName: string;
  applicationId?: mongoose.Types.ObjectId | null;
  applicationName: string;
  severity: LogLevel;
  matchedCount: number;
  thresholdCount: number;
  windowMinutes: number;
  message: string;
  sampleLogId?: mongoose.Types.ObjectId | null;
  status: AlertEventStatus;
  triggeredAt: Date;
  acknowledgedBy?: mongoose.Types.ObjectId | null;
  acknowledgedAt?: Date | null;
  resolvedBy?: mongoose.Types.ObjectId | null;
  resolvedAt?: Date | null;
  emailDispatched: boolean;
}

const alertEventSchema = new Schema<IAlertEvent>(
  {
    ruleId: {
      type: Schema.Types.ObjectId,
      ref: 'AlertRule',
      required: true,
      index: true,
    },
    ruleName: {
      type: String,
      required: true,
      trim: true,
    },
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: 'Application',
      default: null,
      index: true,
    },
    applicationName: {
      type: String,
      trim: true,
      default: 'All Applications',
    },
    severity: {
      type: String,
      enum: ['DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL'],
      required: true,
      index: true,
    },
    matchedCount: {
      type: Number,
      required: true,
      min: 1,
    },
    thresholdCount: {
      type: Number,
      required: true,
      min: 1,
    },
    windowMinutes: {
      type: Number,
      required: true,
      min: 1,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    sampleLogId: {
      type: Schema.Types.ObjectId,
      ref: 'Log',
      default: null,
    },
    status: {
      type: String,
      enum: ['open', 'acknowledged', 'resolved'],
      default: 'open',
      index: true,
    },
    triggeredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    acknowledgedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    emailDispatched: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: false }
);

alertEventSchema.index({ status: 1, triggeredAt: -1 });
alertEventSchema.index({ ruleId: 1, triggeredAt: -1 });

export const AlertEvent = mongoose.model<IAlertEvent>(
  'AlertEvent',
  alertEventSchema
);
