import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodType } from 'zod';
import { AppError, FieldError } from '../utils/AppError';

type ValidationTarget = 'body' | 'query' | 'params';

export const validate = (
  schema: ZodType,
  target: ValidationTarget = 'body'
): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      const errors: FieldError[] = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || target,
        message: issue.message,
      }));

      next(new AppError('Validation failed', 400, errors));
      return;
    }

    if (target === 'body') {
      req.body = result.data;
    }

    next();
  };
};
