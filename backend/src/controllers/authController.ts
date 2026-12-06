import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { IUser, User } from '../models/User';
import { AppError } from '../utils/AppError';
import {
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '../validators/authValidator';

function signToken(user: IUser): string {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

function serializeUser(user: IUser) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, email, password } = req.body as RegisterInput;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      next(new AppError('User with this email already exists', 409));
      return;
    }

    // Always enforce role-safe 'viewer' default on self-registration
    const user = await User.create({
      name,
      email,
      password,
      role: 'viewer',
    });

    const token = signToken(user);

    res.status(201).json({
      success: true,
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email, password } = req.body as LoginInput;

    const user = await User.findOne({ email });
    if (!user) {
      next(new AppError('Invalid email or password', 401));
      return;
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      next(new AppError('Invalid email or password', 401));
      return;
    }

    const token = signToken(user);

    res.json({
      success: true,
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      next(new AppError('User not found', 404));
      return;
    }

    res.json({
      success: true,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const { name, avatarUrl, currentPassword, newPassword } =
      req.body as UpdateProfileInput;

    const user = await User.findById(req.user.id);
    if (!user) {
      next(new AppError('User not found', 404));
      return;
    }

    if (newPassword) {
      if (!currentPassword) {
        next(new AppError('Current password is required to set a new password', 400));
        return;
      }

      const isCurrentValid = await user.comparePassword(currentPassword);
      if (!isCurrentValid) {
        next(new AppError('Current password is incorrect', 400));
        return;
      }

      user.password = newPassword;
    }

    if (name) {
      user.name = name;
    }

    if (avatarUrl !== undefined) {
      user.avatarUrl = avatarUrl;
    }

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const listUsers = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json({
      success: true,
      users: users.map(serializeUser),
    });
  } catch (error) {
    next(error);
  }
};
