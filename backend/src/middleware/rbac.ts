import { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../utils/AppError';

export type UserRole = 'admin' | 'viewer';

export const authorize = (...allowedRoles: UserRole[]): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          'Forbidden: you do not have permission to perform this action.',
          403
        )
      );
      return;
    }

    next();
  };
};
