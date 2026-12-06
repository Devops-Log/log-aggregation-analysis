import mongoose from 'mongoose';
import { z } from 'zod';
import { LOG_LEVELS } from './logValidator';

const optionalObjectId = z
  .union([z.string().trim(), z.null()])
  .optional()
  .refine(
    (val) =>
      val === undefined ||
      val === null ||
      val === '' ||
      mongoose.Types.ObjectId.isValid(val),
    'Invalid applicationId format'
  );

const optionalEmail = z
  .union([
    z.literal(''),
    z.string().trim().email('Invalid notification email address'),
  ])
  .optional();

export const createAlertRuleSchema = z.object({
  name: z
    .string({ error: 'Rule name is required' })
    .trim()
    .min(2, 'Rule name must be at least 2 characters')
    .max(100, 'Rule name must be at most 100 characters'),
  description: z.string().trim().max(500).optional().default(''),
  applicationId: optionalObjectId,
  severity: z.enum(LOG_LEVELS).default('ERROR'),
  keyword: z.string().trim().max(120).optional().default(''),
  thresholdCount: z.coerce
    .number()
    .int()
    .min(1, 'Threshold must be at least 1')
    .max(10000),
  windowMinutes: z.coerce
    .number()
    .int()
    .min(1, 'Window must be at least 1 minute')
    .max(1440),
  cooldownMinutes: z.coerce
    .number()
    .int()
    .min(1, 'Cooldown must be at least 1 minute')
    .max(1440),
  notifyEmail: z.boolean().optional().default(false),
  notificationEmail: optionalEmail,
  isEnabled: z.boolean().optional().default(true),
});

export const updateAlertRuleSchema = createAlertRuleSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export type CreateAlertRuleInput = z.infer<typeof createAlertRuleSchema>;
export type UpdateAlertRuleInput = z.infer<typeof updateAlertRuleSchema>;
