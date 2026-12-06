import { NextFunction, Request, Response } from 'express';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isUnsafeKey(key: string): boolean {
  return (
    FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')
  );
}

export function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 20 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (typeof value === 'object' && !(value instanceof Date)) {
    const input = value as Record<string, unknown>;
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input)) {
      if (isUnsafeKey(key)) {
        continue;
      }
      clean[key] = sanitizeValue(val, depth + 1);
    }
    return clean;
  }

  return value;
}

function sanitizeInPlace(target: Record<string, unknown>, depth = 0): void {
  if (depth > 20 || !target || typeof target !== 'object') {
    return;
  }

  for (const key of Object.keys(target)) {
    if (isUnsafeKey(key)) {
      delete target[key];
      continue;
    }

    const val = target[key];
    if (Array.isArray(val)) {
      target[key] = val.map((item) => sanitizeValue(item, depth + 1));
    } else if (val && typeof val === 'object' && !(val instanceof Date)) {
      sanitizeInPlace(val as Record<string, unknown>, depth + 1);
    }
  }
}

export const sanitizeRequest = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }

  // Express 5 exposes req.query and req.params via getters; mutate safely in place
  if (req.query && typeof req.query === 'object') {
    sanitizeInPlace(req.query as unknown as Record<string, unknown>);
  }

  if (req.params && typeof req.params === 'object') {
    sanitizeInPlace(req.params as unknown as Record<string, unknown>);
  }

  next();
};
