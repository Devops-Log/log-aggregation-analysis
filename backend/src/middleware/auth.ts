import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'viewer';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface TokenPayload extends JwtPayload {
  id?: string;
  email?: string;
  role?: 'admin' | 'viewer';
}

export const protect = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError('Authentication required. Please provide a Bearer token.', 401));
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      next(new AppError('Authentication token is missing.', 401));
      return;
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    if (!decoded.id) {
      next(new AppError('Invalid authentication token payload.', 401));
      return;
    }

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      next(new AppError('User associated with this token no longer exists.', 401));
      return;
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    next(error);
  }
};
