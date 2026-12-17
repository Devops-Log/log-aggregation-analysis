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
}).superRefine((config, ctx) => {
  if (config.NODE_ENV !== 'production') {
    return;
  }

  if (
    config.JWT_SECRET.length < 32 ||
    new Set(config.JWT_SECRET).size < 12 ||
    /password|changeme|change.me|development|test.only|example|placeholder/i.test(
      config.JWT_SECRET
    )
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['JWT_SECRET'],
      message: 'Production requires a strong JWT secret of at least 32 characters',
    });
  }

  const origins = config.CORS_ORIGIN
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const validOrigins = origins.length > 0 && origins.every((origin) => {
    try {
      const url = new URL(origin);

      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        url.pathname === '/' &&
        origin === url.origin
      );
    } catch {
      return false;
    }
  });

  if (!process.env.CORS_ORIGIN || !validOrigins) {
    ctx.addIssue({
      code: 'custom',
      path: ['CORS_ORIGIN'],
      message: 'Production requires explicit valid CORS origins without wildcards',
    });
  }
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
