import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User } from '../models/User';
import { queryAuditLogs, recordAuditLog } from '../services/auditService';
import { AppError } from '../utils/AppError';

export const updateRoleSchema = z.object({
  role: z.enum(['admin', 'viewer'], {
    error: 'Role must be either "admin" or "viewer"',
  }),
});

export const getAdminUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const search = (req.query.search as string | undefined)?.trim();
    const role = req.query.role as string | undefined;

    const filter: Record<string, unknown> = {};
    if (role && role !== 'ALL') {
      filter.role = role;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
      ];
    }

    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      users: users.map((user) => ({
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserRole = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const targetId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      next(new AppError('Invalid user ID format', 400));
      return;
    }

    const { role } = req.body as z.infer<typeof updateRoleSchema>;

    if (targetId === req.user.id && role !== 'admin') {
      next(new AppError('You cannot demote your own admin account', 400));
      return;
    }

    const user = await User.findById(targetId).select('-password');
    if (!user) {
      next(new AppError('User not found', 404));
      return;
    }

    const previousRole = user.role;
    user.role = role;
    await user.save();

    await recordAuditLog({
      actor: req.user,
      action: 'USER_ROLE_UPDATED',
      resourceType: 'User',
      resourceId: targetId,
      details: {
        targetEmail: user.email,
        previousRole,
        newRole: role,
      },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Updated ${user.email} role to ${role}`,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const targetId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      next(new AppError('Invalid user ID format', 400));
      return;
    }

    if (targetId === req.user.id) {
      next(new AppError('You cannot delete your own active account', 400));
      return;
    }

    const deleted = await User.findByIdAndDelete(targetId);
    if (!deleted) {
      next(new AppError('User not found', 404));
      return;
    }

    await recordAuditLog({
      actor: req.user,
      action: 'USER_DELETED',
      resourceType: 'User',
      resourceId: targetId,
      details: {
        targetEmail: deleted.email,
        deletedRole: deleted.role,
      },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Deleted user ${deleted.email}`,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminAuditLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await queryAuditLogs({
      action: req.query.action as string | undefined,
      resourceType: req.query.resourceType as string | undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });

    res.json({
      success: true,
      auditLogs: result.auditLogs,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};
