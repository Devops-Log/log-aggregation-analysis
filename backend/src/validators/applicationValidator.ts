import { z } from 'zod';

export const APPLICATION_ENVIRONMENTS = [
  'production',
  'staging',
  'development',
  'testing',
] as const;

export const createApplicationSchema = z.object({
  name: z
    .string({ error: 'Application name is required' })
    .trim()
    .min(2, 'Application name must be at least 2 characters')
    .max(80, 'Application name must be at most 80 characters'),
  environment: z.enum(APPLICATION_ENVIRONMENTS).default('production'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .default(''),
});

export const updateApplicationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Application name must be at least 2 characters')
      .max(80, 'Application name must be at most 80 characters')
      .optional(),
    environment: z.enum(APPLICATION_ENVIRONMENTS).optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description must be at most 500 characters')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.environment !== undefined ||
      data.description !== undefined ||
      data.isActive !== undefined,
    { message: 'Provide at least one field to update' }
  );

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
