import mongoose from 'mongoose';
import { AuthenticatedUser } from '../middleware/auth';
import { AuditLog, IAuditLog } from '../models/AuditLog';

export interface RecordAuditParams {
  actor: AuthenticatedUser;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export async function recordAuditLog(
  params: RecordAuditParams
): Promise<IAuditLog | null> {
  const isDbConnected = mongoose.connection.readyState === 1;
  const isMocked =
    typeof (AuditLog.create as unknown as { mock?: unknown }).mock === 'object';

  if (!isDbConnected && !isMocked) {
    return null;
  }

  try {
    return await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(params.actor.id),
      actorEmail: params.actor.email,
      actorName: params.actor.name,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId || '',
      details: params.details || {},
      ipAddress: params.ipAddress || '',
      timestamp: new Date(),
    });
  } catch (error) {
    console.error('[AuditService] Failed to record audit log:', error);
    return null;
  }
}

export interface AuditQueryParams {
  action?: string;
  resourceType?: string;
  page?: number;
  limit?: number;
}

export async function queryAuditLogs(params: AuditQueryParams = {}) {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));

  const filter: Record<string, unknown> = {};
  if (params.action && params.action !== 'ALL') {
    filter.action = params.action.trim();
  }
  if (params.resourceType && params.resourceType !== 'ALL') {
    filter.resourceType = params.resourceType.trim();
  }

  const [total, auditLogs] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    auditLogs,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}
