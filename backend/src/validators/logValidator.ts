import { z } from 'zod';

export const LOG_LEVELS = [
  'DEBUG',
  'INFO',
  'WARN',
  'ERROR',
  'CRITICAL',
] as const;

export const ingestLogSchema = z.object({
  service: z.string().trim().min(1).max(100).optional(),
  environment: z.string().trim().min(1).max(50).optional(),
  level: z.enum(LOG_LEVELS, {
    error: 'Level must be one of DEBUG, INFO, WARN, ERROR, CRITICAL',
  }),
  message: z
    .string({ error: 'Log message is required' })
    .trim()
    .min(1, 'Log message is required')
    .max(10000, 'Log message must be at most 10000 characters'),
  traceId: z.string().trim().max(128).optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
  timestamp: z
    .union([z.string(), z.date()])
    .optional()
    .refine(
      (val) => val === undefined || !Number.isNaN(new Date(val).getTime()),
      'Invalid timestamp format'
    ),
});

export const batchIngestLogSchema = z.object({
  logs: z
    .array(ingestLogSchema, { error: 'logs array is required' })
    .min(1, 'At least 1 log entry is required')
    .max(500, 'Batch ingestion supports at most 500 log entries per request'),
});

export const seedLogsSchema = z.object({
  applicationId: z.string().trim().min(1, 'applicationId is required').optional(),
  count: z.coerce.number().int().min(1).max(200).optional().default(30),
});

export type IngestLogInput = z.infer<typeof ingestLogSchema>;
export type BatchIngestLogInput = z.infer<typeof batchIngestLogSchema>;
export type SeedLogsInput = z.infer<typeof seedLogsSchema>;
