import type { CorsOptions } from 'cors';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

function parseAllowedOrigins(rawOrigin: string): Set<string> {
  return new Set(
    rawOrigin
      .split(',')
      .map((item) => item.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
}

export function createCorsOptions(): CorsOptions {
  const allowedOrigins = parseAllowedOrigins(env.CORS_ORIGIN);

  return {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      const normalized = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.has(normalized) || allowedOrigins.has('*')) {
        callback(null, true);
        return;
      }

      callback(new AppError(`CORS policy: origin "${origin}" is not allowed`, 403));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
    exposedHeaders: ['Content-Disposition'],
  };
}

export const securityHeaders = helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

const skipInTest = () => env.NODE_ENV === 'test';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: skipInTest,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

export const ingestRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: skipInTest,
  message: {
    success: false,
    message: 'Log ingestion rate limit exceeded. Please slow down requests.',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: (req) =>
    skipInTest() ||
    req.path === '/logs/stream' ||
    req.path.startsWith('/logs/ingest'),
  message: {
    success: false,
    message: 'API rate limit exceeded. Please try again later.',
  },
});
