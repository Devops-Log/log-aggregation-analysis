import mongoose, { SortOrder } from 'mongoose';
import { AuthenticatedApplication } from '../middleware/apiKeyAuth';
import { ILog, Log, LogLevel } from '../models/Log';
import { evaluateAlertRulesForLogs } from './alertEngine';
import { sseService } from './sseService';
import { AppError } from '../utils/AppError';
import {
  sanitizeLogMessage,
  sanitizeLogMetadata,
} from '../utils/logSanitizer';
import { IngestLogInput, LOG_LEVELS } from '../validators/logValidator';

export interface LogQueryParams {
  search?: string;
  applicationId?: string;
  service?: string;
  level?: string;
  environment?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
}

export interface PaginationMetadata {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

const ALLOWED_SORT_FIELDS = new Set([
  'timestamp',
  'level',
  'service',
  'environment',
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildLogPayload(
  application: AuthenticatedApplication,
  input: IngestLogInput
) {
  return {
    applicationId: new mongoose.Types.ObjectId(application.id),
    service: input.service || application.name,
    environment: input.environment || application.environment,
    level: input.level,
    message: sanitizeLogMessage(input.message),
    traceId: input.traceId,
    metadata: sanitizeLogMetadata(input.metadata),
    timestamp: input.timestamp ? new Date(input.timestamp) : new Date(),
  };
}

export async function ingestSingleLog(
  application: AuthenticatedApplication,
  input: IngestLogInput
): Promise<ILog> {
  const payload = buildLogPayload(application, input);
  const created = await Log.create(payload);
  sseService.broadcastLog(created);
  try {
    await evaluateAlertRulesForLogs([created]);
  } catch (err) {
    console.error('[AlertEngine] Evaluation error:', err);
  }
  return created;
}

export async function ingestBatchLogs(
  application: AuthenticatedApplication,
  inputs: IngestLogInput[]
): Promise<{ insertedCount: number; logs: ILog[] }> {
  const docs = inputs.map((item) => buildLogPayload(application, item));
  const inserted = (await Log.insertMany(docs)) as unknown as ILog[];
  sseService.broadcastLogs(inserted as unknown[]);
  try {
    await evaluateAlertRulesForLogs(inserted);
  } catch (err) {
    console.error('[AlertEngine] Batch evaluation error:', err);
  }
  return {
    insertedCount: inserted.length,
    logs: inserted,
  };
}

export async function queryLogs(
  params: LogQueryParams
): Promise<{ logs: ILog[]; pagination: PaginationMetadata }> {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));

  const filter: Record<string, unknown> = {};

  if (params.applicationId && params.applicationId !== 'ALL') {
    if (!mongoose.Types.ObjectId.isValid(params.applicationId)) {
      throw new AppError('Invalid applicationId filter', 400);
    }
    filter.applicationId = new mongoose.Types.ObjectId(params.applicationId);
  }

  if (params.service && params.service !== 'ALL') {
    filter.service = params.service.trim();
  }

  if (params.environment && params.environment !== 'ALL') {
    filter.environment = params.environment.trim();
  }

  if (params.level && params.level !== 'ALL') {
    const requestedLevels = params.level
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);

    const invalidLevels = requestedLevels.filter(
      (lvl) => !(LOG_LEVELS as readonly string[]).includes(lvl)
    );
    if (invalidLevels.length > 0) {
      throw new AppError(
        `Invalid log level filter: ${invalidLevels.join(', ')}`,
        400
      );
    }

    if (requestedLevels.length === 1) {
      filter.level = requestedLevels[0] as LogLevel;
    } else if (requestedLevels.length > 1) {
      filter.level = { $in: requestedLevels };
    }
  }

  if (params.from || params.to) {
    const timestampFilter: Record<string, Date> = {};

    if (params.from) {
      const fromDate = new Date(params.from);
      if (Number.isNaN(fromDate.getTime())) {
        throw new AppError('Invalid "from" date filter', 400);
      }
      timestampFilter.$gte = fromDate;
    }

    if (params.to) {
      const toDate = new Date(params.to);
      if (Number.isNaN(toDate.getTime())) {
        throw new AppError('Invalid "to" date filter', 400);
      }
      timestampFilter.$lte = toDate;
    }

    filter.timestamp = timestampFilter;
  }

  if (params.search && params.search.trim()) {
    const escaped = escapeRegex(params.search.trim());
    filter.$or = [
      { message: { $regex: escaped, $options: 'i' } },
      { service: { $regex: escaped, $options: 'i' } },
      { traceId: { $regex: escaped, $options: 'i' } },
    ];
  }

  const sortBy =
    params.sortBy && ALLOWED_SORT_FIELDS.has(params.sortBy)
      ? params.sortBy
      : 'timestamp';
  const sortDirection: SortOrder =
    params.sortOrder?.toLowerCase() === 'asc' ? 1 : -1;

  const sortSpec: Record<string, SortOrder> = {
    [sortBy]: sortDirection,
    ...(sortBy !== 'timestamp' ? { timestamp: -1 } : {}),
  };

  const total = await Log.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const logs = await Log.find(filter)
    .select('applicationId service environment level message traceId metadata timestamp')
    .populate('applicationId', 'name environment apiKeyPrefix')
    .sort(sortSpec)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return {
    logs: logs as unknown as ILog[],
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

export async function findLogById(id: string): Promise<ILog> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid log ID format', 400);
  }

  const log = await Log.findById(id)
    .select('applicationId service environment level message traceId metadata timestamp')
    .populate('applicationId', 'name environment apiKeyPrefix')
    .lean();
  if (!log) {
    throw new AppError('Log entry not found', 404);
  }

  return log as unknown as ILog;
}
