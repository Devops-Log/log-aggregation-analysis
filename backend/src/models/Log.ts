import mongoose, { Document, Schema } from 'mongoose';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';

export interface ILog extends Document {
  applicationId?: mongoose.Types.ObjectId;
  service: string;
  environment: string;
  level: LogLevel;
  message: string;
  traceId?: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

const logSchema = new Schema<ILog>(
  {
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: 'Application',
      index: true,
    },
    service: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    environment: {
      type: String,
      trim: true,
      default: 'production',
      index: true,
    },
    level: {
      type: String,
      enum: ['DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL'],
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    traceId: {
      type: String,
      trim: true,
      index: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: false }
);

// Compound indexes for high-throughput application & service log querying
logSchema.index({ applicationId: 1, level: 1, timestamp: -1 });
logSchema.index({ service: 1, level: 1, timestamp: -1 });
logSchema.index({ environment: 1, timestamp: -1 });
logSchema.index({ timestamp: -1 });
// Text index for full-text message search
logSchema.index({ message: 'text' });

export const Log = mongoose.model<ILog>('Log', logSchema);
