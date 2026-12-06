import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { AlertEvent } from '../models/AlertEvent';
import { AlertRule } from '../models/AlertRule';
import { Application } from '../models/Application';
import { AppError } from '../utils/AppError';
import {
  CreateAlertRuleInput,
  UpdateAlertRuleInput,
} from '../validators/alertValidator';

function assertValidObjectId(id: string, label: string): void {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label} ID format`, 400);
  }
}

export const listAlertRules = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const rules = await AlertRule.find()
      .populate('applicationId', 'name environment')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      rules,
    });
  } catch (error) {
    next(error);
  }
};

export const createAlertRule = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const input = req.body as CreateAlertRuleInput;
    let resolvedAppId: mongoose.Types.ObjectId | null = null;

    if (input.applicationId && input.applicationId.trim()) {
      const appExists = await Application.findById(input.applicationId);
      if (!appExists) {
        next(new AppError('Referenced application not found', 404));
        return;
      }
      resolvedAppId = new mongoose.Types.ObjectId(input.applicationId);
    }

    const created = await AlertRule.create({
      name: input.name,
      description: input.description ?? '',
      applicationId: resolvedAppId,
      severity: input.severity,
      keyword: input.keyword ?? '',
      thresholdCount: input.thresholdCount,
      windowMinutes: input.windowMinutes,
      cooldownMinutes: input.cooldownMinutes,
      notifyEmail: input.notifyEmail ?? false,
      notificationEmail: input.notificationEmail ?? '',
      isEnabled: input.isEnabled ?? true,
      createdBy: new mongoose.Types.ObjectId(req.user.id),
    });

    await created.populate('applicationId', 'name environment');
    await created.populate('createdBy', 'name email');

    res.status(201).json({
      success: true,
      rule: created,
    });
  } catch (error) {
    next(error);
  }
};

export const updateAlertRule = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = String(req.params.id);
    assertValidObjectId(id, 'alert rule');

    const rule = await AlertRule.findById(id);
    if (!rule) {
      next(new AppError('Alert rule not found', 404));
      return;
    }

    const input = req.body as UpdateAlertRuleInput;

    if (input.applicationId !== undefined) {
      if (!input.applicationId) {
        rule.applicationId = null;
      } else {
        const appExists = await Application.findById(input.applicationId);
        if (!appExists) {
          next(new AppError('Referenced application not found', 404));
          return;
        }
        rule.applicationId = new mongoose.Types.ObjectId(input.applicationId);
      }
    }

    if (input.name !== undefined) rule.name = input.name;
    if (input.description !== undefined) rule.description = input.description;
    if (input.severity !== undefined) rule.severity = input.severity;
    if (input.keyword !== undefined) rule.keyword = input.keyword;
    if (input.thresholdCount !== undefined) {
      rule.thresholdCount = input.thresholdCount;
    }
    if (input.windowMinutes !== undefined) {
      rule.windowMinutes = input.windowMinutes;
    }
    if (input.cooldownMinutes !== undefined) {
      rule.cooldownMinutes = input.cooldownMinutes;
    }
    if (input.notifyEmail !== undefined) rule.notifyEmail = input.notifyEmail;
    if (input.notificationEmail !== undefined) {
      rule.notificationEmail = input.notificationEmail;
    }
    if (input.isEnabled !== undefined) rule.isEnabled = input.isEnabled;

    await rule.save();
    await rule.populate('applicationId', 'name environment');
    await rule.populate('createdBy', 'name email');

    res.json({
      success: true,
      rule,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleAlertRule = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = String(req.params.id);
    assertValidObjectId(id, 'alert rule');

    const rule = await AlertRule.findById(id);
    if (!rule) {
      next(new AppError('Alert rule not found', 404));
      return;
    }

    rule.isEnabled = !rule.isEnabled;
    await rule.save();
    await rule.populate('applicationId', 'name environment');
    await rule.populate('createdBy', 'name email');

    res.json({
      success: true,
      rule,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAlertRule = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = String(req.params.id);
    assertValidObjectId(id, 'alert rule');

    const deleted = await AlertRule.findByIdAndDelete(id);
    if (!deleted) {
      next(new AppError('Alert rule not found', 404));
      return;
    }

    res.json({
      success: true,
      message: 'Alert rule deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const listAlertEvents = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const status = req.query.status as string | undefined;
    const severity = req.query.severity as string | undefined;
    const applicationId = req.query.applicationId as string | undefined;

    const filter: Record<string, unknown> = {};
    if (status && status !== 'ALL') {
      filter.status = status;
    }
    if (severity && severity !== 'ALL') {
      filter.severity = severity;
    }
    if (applicationId && applicationId !== 'ALL') {
      assertValidObjectId(applicationId, 'applicationId');
      filter.applicationId = new mongoose.Types.ObjectId(applicationId);
    }

    const [total, openCount, events] = await Promise.all([
      AlertEvent.countDocuments(filter),
      AlertEvent.countDocuments({ status: 'open' }),
      AlertEvent.find(filter)
        .populate('acknowledgedBy', 'name email')
        .populate('resolvedBy', 'name email')
        .sort({ triggeredAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    res.json({
      success: true,
      events,
      openCount,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const acknowledgeAlertEvent = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const id = String(req.params.id);
    assertValidObjectId(id, 'alert event');

    const event = await AlertEvent.findById(id);
    if (!event) {
      next(new AppError('Alert event not found', 404));
      return;
    }

    if (event.status === 'resolved') {
      next(new AppError('Resolved alert events cannot be reverted to acknowledged', 400));
      return;
    }

    event.status = 'acknowledged';
    event.acknowledgedBy = new mongoose.Types.ObjectId(req.user.id);
    event.acknowledgedAt = new Date();
    await event.save();

    await event.populate('acknowledgedBy', 'name email');
    await event.populate('resolvedBy', 'name email');

    res.json({
      success: true,
      event,
    });
  } catch (error) {
    next(error);
  }
};

export const resolveAlertEvent = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const id = String(req.params.id);
    assertValidObjectId(id, 'alert event');

    const event = await AlertEvent.findById(id);
    if (!event) {
      next(new AppError('Alert event not found', 404));
      return;
    }

    const now = new Date();
    if (!event.acknowledgedAt) {
      event.acknowledgedBy = new mongoose.Types.ObjectId(req.user.id);
      event.acknowledgedAt = now;
    }
    event.status = 'resolved';
    event.resolvedBy = new mongoose.Types.ObjectId(req.user.id);
    event.resolvedAt = now;
    await event.save();

    await event.populate('acknowledgedBy', 'name email');
    await event.populate('resolvedBy', 'name email');

    res.json({
      success: true,
      event,
    });
  } catch (error) {
    next(error);
  }
};
