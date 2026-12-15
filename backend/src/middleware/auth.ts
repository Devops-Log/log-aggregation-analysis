import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/security';

export interface AuthUser {
  id: string;
  email: string;
  role: 'admin' | 'viewer';
}

/** Requires a valid `Authorization: Bearer <JWT>` header. */
export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const payload = jwt.verify(token, getJwtSecret()) as jwt.JwtPayload & Partial<AuthUser>;
    if (!payload.id || !payload.role) {
      res.status(401).json({ error: 'Invalid authentication token' });
      return;
    }
    res.locals.user = { id: String(payload.id), email: String(payload.email), role: payload.role } as AuthUser;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
};

/** Must be used after requireAuth. */
export const requireRole =
  (role: AuthUser['role']) =>
  (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.user as AuthUser | undefined;
    if (!user || user.role !== role) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
