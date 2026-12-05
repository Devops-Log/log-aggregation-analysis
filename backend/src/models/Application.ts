import mongoose, { Document, Schema } from 'mongoose';

export type ApplicationEnvironment =
  | 'production'
  | 'staging'
  | 'development'
  | 'testing';

export interface IApplication extends Document {
  name: string;
  environment: ApplicationEnvironment;
  description: string;
  owner: mongoose.Types.ObjectId;
  apiKeyHash: string;
  apiKeyPrefix: string;
  isActive: boolean;
  lastUsedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const applicationSchema = new Schema<IApplication>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    environment: {
      type: String,
      enum: ['production', 'staging', 'development', 'testing'],
      default: 'production',
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    apiKeyHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    apiKeyPrefix: {
      type: String,
      required: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.apiKeyHash;
        return ret;
      },
    },
    toObject: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.apiKeyHash;
        return ret;
      },
    },
  }
);

applicationSchema.index({ name: 1, environment: 1 }, { unique: true });
applicationSchema.index({ isActive: 1, createdAt: -1 });

export const Application = mongoose.model<IApplication>(
  'Application',
  applicationSchema
);
