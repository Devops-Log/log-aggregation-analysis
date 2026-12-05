import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z
    .string({ error: 'MONGO_URI is required' })
    .trim()
    .min(1, 'MONGO_URI is required'),
  JWT_SECRET: z
    .string({ error: 'JWT_SECRET is required' })
    .trim()
    .min(16, 'JWT_SECRET must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.string().trim().min(1).default('7d'),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');
  console.error(`[Config] Invalid environment variables:\n${details}`);
  process.exit(1);
}

export const env = parsed.data;
export type EnvConfig = typeof env;
