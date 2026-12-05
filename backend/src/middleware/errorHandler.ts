import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError, FieldError } from '../utils/AppError';

interface ErrorResponseBody {
  success: false;
  message: string;
  errors?: FieldError[];
  stack?: string;
}

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500;
  let message = 'Internal server error';
  let errors: FieldError[] | undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    errors = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
  } else if (err instanceof SyntaxError && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON request body';
  } else if (err && typeof err === 'object') {
    const e = err as {
      name?: string;
      message?: string;
      code?: number;
      path?: string;
      value?: unknown;
      keyValue?: Record<string, unknown>;
      errors?: Record<string, { path?: string; message?: string }>;
    };

    if (e.name === 'ValidationError' && e.errors) {
      statusCode = 400;
      message = 'Database validation failed';
      errors = Object.values(e.errors).map((item) => ({
        field: item.path || 'field',
        message: item.message || 'Invalid value',
      }));
    } else if (e.name === 'CastError') {
      statusCode = 400;
      message = `Invalid ${e.path || 'identifier'}: ${String(e.value ?? '')}`;
    } else if (e.code === 11000) {
      statusCode = 409;
      const fields = e.keyValue ? Object.keys(e.keyValue) : ['resource'];
      message = `Duplicate value for ${fields.join(', ')}`;
      errors = fields.map((field) => ({
        field,
        message: `${field} already exists`,
      }));
    } else if (e.name === 'JsonWebTokenError') {
      statusCode = 401;
      message = 'Invalid authentication token';
    } else if (e.name === 'TokenExpiredError') {
      statusCode = 401;
      message = 'Authentication token has expired';
    } else if (e.message && env.NODE_ENV !== 'production') {
      message = e.message;
    }
  }

  if (statusCode >= 500 && env.NODE_ENV !== 'test') {
    console.error('[ErrorHandler]', err);
  }

  const body: ErrorResponseBody = {
    success: false,
    message,
  };

  if (errors && errors.length > 0) {
    body.errors = errors;
  }

  if (env.NODE_ENV === 'development' && err instanceof Error && err.stack && statusCode >= 500) {
    body.stack = err.stack;
  }

  res.status(statusCode).json(body);
};
