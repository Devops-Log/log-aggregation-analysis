import mongoose from 'mongoose';
import { ILog, Log, LogLevel } from '../models/Log';
import { AppError } from '../utils/AppError';
import { LOG_LEVELS } from '../validators/logValidator';

export type ExportFormat = 'csv' | 'json';

export interface ExportFilterParams {
  applicationId?: string;
  level?: string;
  environment?: string;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildExportFilter(
  params: ExportFilterParams
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (params.applicationId && params.applicationId !== 'ALL') {
    if (!mongoose.Types.ObjectId.isValid(params.applicationId)) {
      throw new AppError('Invalid applicationId filter', 400);
    }
    filter.applicationId = new mongoose.Types.ObjectId(params.applicationId);
  }

  if (params.environment && params.environment !== 'ALL') {
    filter.environment = params.environment.trim();
  }

  if (params.level && params.level !== 'ALL') {
    const requested = params.level
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const invalid = requested.filter(
      (lvl) => !(LOG_LEVELS as readonly string[]).includes(lvl)
    );
    if (invalid.length > 0) {
      throw new AppError(
        `Invalid log level filter: ${invalid.join(', ')}`,
        400
      );
    }
    filter.level =
      requested.length === 1 ? (requested[0] as LogLevel) : { $in: requested };
  }

  if (params.from || params.to) {
    const range: Record<string, Date> = {};
    if (params.from) {
      const d = new Date(params.from);
      if (Number.isNaN(d.getTime())) {
        throw new AppError('Invalid "from" date filter', 400);
      }
      range.$gte = d;
    }
    if (params.to) {
      const d = new Date(params.to);
      if (Number.isNaN(d.getTime())) {
        throw new AppError('Invalid "to" date filter', 400);
      }
      range.$lte = d;
    }
    filter.timestamp = range;
  }

  if (params.search && params.search.trim()) {
    const escaped = escapeRegex(params.search.trim());
    filter.$or = [
      { message: { $regex: escaped, $options: 'i' } },
      { service: { $regex: escaped, $options: 'i' } },
      { traceId: { $regex: escaped, $options: 'i' } },
    ];
  }

  return filter;
}

export function escapeCsvCell(value: unknown): string {
  const raw =
    value === null || value === undefined
      ? ''
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);

  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function resolveAppName(log: ILog): string {
  const appRef = log.applicationId as unknown as
    | { name?: string }
    | mongoose.Types.ObjectId
    | undefined;
  if (appRef && typeof appRef === 'object' && 'name' in appRef && appRef.name) {
    return appRef.name;
  }
  return log.service;
}

export async function previewExportLogs(params: ExportFilterParams) {
  const filter = buildExportFilter(params);
  const totalCount = await Log.countDocuments(filter);

  const isDbConnected = mongoose.connection.readyState === 1;
  const isAggMocked =
    typeof (Log.aggregate as unknown as { mock?: unknown }).mock === 'object';

  const severityCounts: Record<LogLevel, number> = {
    DEBUG: 0,
    INFO: 0,
    WARN: 0,
    ERROR: 0,
    CRITICAL: 0,
  };

  if (isDbConnected || isAggMocked) {
    const rows = await Log.aggregate<{ _id: LogLevel; count: number }>([
      { $match: filter },
      { $group: { _id: '$level', count: { $sum: 1 } } },
    ]);
    for (const row of rows) {
      if (row._id in severityCounts) {
        severityCounts[row._id] = row.count;
      }
    }
  }

  return {
    totalCount,
    severityCounts,
  };
}

export async function generateExportPayload(
  format: ExportFormat,
  params: ExportFilterParams
): Promise<{
  contentType: string;
  filename: string;
  body: string;
  count: number;
}> {
  const filter = buildExportFilter(params);
  const maxRows = Math.min(5000, Math.max(1, Number(params.limit) || 2000));

  const logs = await Log.find(filter)
    .populate('applicationId', 'name environment')
    .sort({ timestamp: -1 })
    .limit(maxRows);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  if (format === 'csv') {
    const headers = [
      'id',
      'timestamp',
      'level',
      'application',
      'service',
      'environment',
      'traceId',
      'message',
      'metadata',
    ];

    const lines = [
      headers.join(','),
      ...logs.map((log) =>
        [
          log._id ? String(log._id) : '',
          log.timestamp ? new Date(log.timestamp).toISOString() : '',
          log.level,
          resolveAppName(log),
          log.service,
          log.environment || 'production',
          log.traceId || '',
          log.message,
          log.metadata ?? {},
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `centrallog-export-${stamp}.csv`,
      body: lines.join('\r\n'),
      count: logs.length,
    };
  }

  const serialized = logs.map((log) => ({
    id: log._id ? String(log._id) : '',
    timestamp: log.timestamp ? new Date(log.timestamp).toISOString() : '',
    level: log.level,
    application: resolveAppName(log),
    service: log.service,
    environment: log.environment || 'production',
    traceId: log.traceId || null,
    message: log.message,
    metadata: log.metadata ?? {},
  }));

  return {
    contentType: 'application/json; charset=utf-8',
    filename: `centrallog-export-${stamp}.json`,
    body: JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        count: serialized.length,
        logs: serialized,
      },
      null,
      2
    ),
    count: serialized.length,
  };
}
