import mongoose from 'mongoose';
import { Application } from '../models/Application';
import { Log, LogLevel } from '../models/Log';
import { AppError } from '../utils/AppError';

export type AnalyticsRange = '1h' | '24h' | '7d' | '30d';

export const ALLOWED_RANGES: readonly AnalyticsRange[] = [
  '1h',
  '24h',
  '7d',
  '30d',
];

const RANGE_MS: Record<AnalyticsRange, number> = {
  '1h': 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

export interface AnalyticsFilterInput {
  range?: string;
  applicationId?: string;
}

export interface SeverityBreakdownItem {
  level: LogLevel;
  count: number;
}

export interface ErrorSpikeSummary {
  isSpike: boolean;
  recentErrors: number;
  previousErrors: number;
  recentErrorRate: number;
  previousErrorRate: number;
  deltaPercent: number;
  summary: string;
}

export interface TimeseriesBucket {
  bucket: string;
  timestamp: string;
  total: number;
  errors: number;
  warnings: number;
  info: number;
}

export interface AnalyticsTimeseriesResult {
  range: AnalyticsRange;
  granularity: '5m' | 'hour' | 'day';
  series: TimeseriesBucket[];
}

export type HealthStatus = 'healthy' | 'degraded' | 'critical';

export interface ApplicationHealthStat {
  id: string;
  name: string;
  environment: string;
  isActive: boolean;
  isRegistered: boolean;
  apiKeyPrefix?: string;
  totalLogs: number;
  errorCount: number;
  warnCount: number;
  criticalCount: number;
  sampleLogsCount: number;
  errorRate: number;
  healthStatus: HealthStatus;
  healthScore: number;
  healthReason: string;
  lastLogAt: string | null;
}

export interface AnalyticsApplicationsResult {
  range: AnalyticsRange;
  applications: ApplicationHealthStat[];
}

export interface AnalyticsSummaryResult {
  range: AnalyticsRange;
  windowStart: string;
  windowEnd: string;
  totalLogs: number;
  debugCount: number;
  infoCount: number;
  warnCount: number;
  errorCount: number;
  criticalCount: number;
  sampleLogsCount: number;
  errorRate: number;
  activeApplications: number;
  totalApplications: number;
  activeServicesCount: number;
  severityBreakdown: SeverityBreakdownItem[];
  spikeSummary: ErrorSpikeSummary;
}

export function normalizeRange(rawRange?: string): AnalyticsRange {
  if (!rawRange) return '24h';
  if ((ALLOWED_RANGES as readonly string[]).includes(rawRange)) {
    return rawRange as AnalyticsRange;
  }
  throw new AppError(
    `Invalid range "${rawRange}". Expected one of: ${ALLOWED_RANGES.join(', ')}`,
    400
  );
}

export function resolveRangeWindow(range: AnalyticsRange): {
  startDate: Date;
  endDate: Date;
} {
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - RANGE_MS[range]);
  return { startDate, endDate };
}

export function buildAnalyticsMatchStage(input: {
  startDate: Date;
  endDate: Date;
  applicationId?: string;
}): Record<string, unknown> {
  const match: Record<string, unknown> = {
    timestamp: { $gte: input.startDate, $lte: input.endDate },
  };

  if (input.applicationId && input.applicationId !== 'ALL') {
    if (!mongoose.Types.ObjectId.isValid(input.applicationId)) {
      throw new AppError('Invalid applicationId filter', 400);
    }
    match.applicationId = new mongoose.Types.ObjectId(input.applicationId);
  }

  return match;
}

interface SummaryAggRow {
  totalLogs: number;
  debugCount: number;
  infoCount: number;
  warnCount: number;
  errorCount: number;
  criticalCount: number;
  sampleLogsCount: number;
  distinctServices: string[];
}

interface SpikeFacetRow {
  recent: Array<{ total: number; errors: number }>;
  previous: Array<{ total: number; errors: number }>;
}

export async function getAnalyticsSummary(
  filters: AnalyticsFilterInput = {}
): Promise<AnalyticsSummaryResult> {
  const range = normalizeRange(filters.range);
  const { startDate, endDate } = resolveRangeWindow(range);
  const matchStage = buildAnalyticsMatchStage({
    startDate,
    endDate,
    applicationId: filters.applicationId,
  });

  const midpoint = new Date(
    startDate.getTime() + (endDate.getTime() - startDate.getTime()) / 2
  );

  const [aggRows, spikeRows, activeApplications, totalApplications] =
    await Promise.all([
      Log.aggregate<SummaryAggRow>([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalLogs: { $sum: 1 },
            debugCount: {
              $sum: { $cond: [{ $eq: ['$level', 'DEBUG'] }, 1, 0] },
            },
            infoCount: {
              $sum: { $cond: [{ $eq: ['$level', 'INFO'] }, 1, 0] },
            },
            warnCount: {
              $sum: { $cond: [{ $eq: ['$level', 'WARN'] }, 1, 0] },
            },
            errorCount: {
              $sum: { $cond: [{ $eq: ['$level', 'ERROR'] }, 1, 0] },
            },
            criticalCount: {
              $sum: { $cond: [{ $eq: ['$level', 'CRITICAL'] }, 1, 0] },
            },
            sampleLogsCount: {
              $sum: {
                $cond: [{ $eq: ['$metadata.isSample', true] }, 1, 0],
              },
            },
            distinctServices: { $addToSet: '$service' },
          },
        },
      ]),
      Log.aggregate<SpikeFacetRow>([
        { $match: matchStage },
        {
          $facet: {
            recent: [
              { $match: { timestamp: { $gte: midpoint } } },
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  errors: {
                    $sum: {
                      $cond: [{ $in: ['$level', ['ERROR', 'CRITICAL']] }, 1, 0],
                    },
                  },
                },
              },
            ],
            previous: [
              { $match: { timestamp: { $lt: midpoint } } },
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  errors: {
                    $sum: {
                      $cond: [{ $in: ['$level', ['ERROR', 'CRITICAL']] }, 1, 0],
                    },
                  },
                },
              },
            ],
          },
        },
      ]),
      Application.countDocuments({ isActive: true }),
      Application.countDocuments({}),
    ]);

  const stats: SummaryAggRow = aggRows[0] ?? {
    totalLogs: 0,
    debugCount: 0,
    infoCount: 0,
    warnCount: 0,
    errorCount: 0,
    criticalCount: 0,
    sampleLogsCount: 0,
    distinctServices: [],
  };

  const combinedErrors = stats.errorCount + stats.criticalCount;
  const errorRate =
    stats.totalLogs > 0
      ? Number(((combinedErrors / stats.totalLogs) * 100).toFixed(2))
      : 0;

  const recentBucket = spikeRows[0]?.recent[0] ?? { total: 0, errors: 0 };
  const prevBucket = spikeRows[0]?.previous[0] ?? { total: 0, errors: 0 };

  const recentErrorRate =
    recentBucket.total > 0
      ? Number(((recentBucket.errors / recentBucket.total) * 100).toFixed(2))
      : 0;
  const previousErrorRate =
    prevBucket.total > 0
      ? Number(((prevBucket.errors / prevBucket.total) * 100).toFixed(2))
      : 0;

  const deltaPercent = Number(
    (recentErrorRate - previousErrorRate).toFixed(2)
  );
  const isSpike =
    recentBucket.errors >= 3 &&
    (recentBucket.errors > prevBucket.errors * 1.5 || deltaPercent >= 5);

  const summary =
    stats.totalLogs === 0
      ? 'No logs recorded in selected window.'
      : isSpike
        ? `Error spike detected: ${recentBucket.errors} errors in recent half vs ${prevBucket.errors} earlier (+${deltaPercent}%).`
        : `Error frequency stable (${recentErrorRate}% recent vs ${previousErrorRate}% prior).`;

  return {
    range,
    windowStart: startDate.toISOString(),
    windowEnd: endDate.toISOString(),
    totalLogs: stats.totalLogs,
    debugCount: stats.debugCount,
    infoCount: stats.infoCount,
    warnCount: stats.warnCount,
    errorCount: stats.errorCount,
    criticalCount: stats.criticalCount,
    sampleLogsCount: stats.sampleLogsCount,
    errorRate,
    activeApplications,
    totalApplications,
    activeServicesCount: stats.distinctServices.length,
    severityBreakdown: [
      { level: 'DEBUG', count: stats.debugCount },
      { level: 'INFO', count: stats.infoCount },
      { level: 'WARN', count: stats.warnCount },
      { level: 'ERROR', count: stats.errorCount },
      { level: 'CRITICAL', count: stats.criticalCount },
    ],
    spikeSummary: {
      isSpike,
      recentErrors: recentBucket.errors,
      previousErrors: prevBucket.errors,
      recentErrorRate,
      previousErrorRate,
      deltaPercent,
      summary,
    },
  };
}

interface TimeseriesAggRow {
  timestamp: Date;
  bucket: string;
  total: number;
  errors: number;
  warnings: number;
  info: number;
}

function formatUtcBucket(date: Date, granularity: '5m' | 'hour' | 'day'): string {
  const iso = date.toISOString();
  if (granularity === 'day') {
    return iso.slice(0, 10);
  }
  return iso.slice(11, 16);
}

function alignToBucketStart(
  date: Date,
  granularity: '5m' | 'hour' | 'day'
): Date {
  const aligned = new Date(date);
  if (granularity === 'day') {
    aligned.setUTCHours(0, 0, 0, 0);
  } else if (granularity === 'hour') {
    aligned.setUTCMinutes(0, 0, 0);
  } else {
    const mins = aligned.getUTCMinutes();
    aligned.setUTCMinutes(Math.floor(mins / 5) * 5, 0, 0);
  }
  return aligned;
}

export async function getAnalyticsTimeseries(
  filters: AnalyticsFilterInput = {}
): Promise<AnalyticsTimeseriesResult> {
  const range = normalizeRange(filters.range);
  const { startDate, endDate } = resolveRangeWindow(range);
  const matchStage = buildAnalyticsMatchStage({
    startDate,
    endDate,
    applicationId: filters.applicationId,
  });

  const granularity: '5m' | 'hour' | 'day' =
    range === '1h' ? '5m' : range === '24h' ? 'hour' : 'day';

  const dateTruncSpec =
    granularity === '5m'
      ? { date: '$timestamp', unit: 'minute', binSize: 5 }
      : granularity === 'hour'
        ? { date: '$timestamp', unit: 'hour' }
        : { date: '$timestamp', unit: 'day' };

  const dateFormat = granularity === 'day' ? '%Y-%m-%d' : '%H:%M';

  const rows = await Log.aggregate<TimeseriesAggRow>([
    { $match: matchStage },
    {
      $group: {
        _id: { $dateTrunc: dateTruncSpec },
        total: { $sum: 1 },
        errors: {
          $sum: {
            $cond: [{ $in: ['$level', ['ERROR', 'CRITICAL']] }, 1, 0],
          },
        },
        warnings: {
          $sum: { $cond: [{ $eq: ['$level', 'WARN'] }, 1, 0] },
        },
        info: {
          $sum: { $cond: [{ $in: ['$level', ['INFO', 'DEBUG']] }, 1, 0] },
        },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        timestamp: '$_id',
        bucket: { $dateToString: { format: dateFormat, date: '$_id' } },
        total: 1,
        errors: 1,
        warnings: 1,
        info: 1,
      },
    },
  ]);

  const bucketMap = new Map<number, TimeseriesAggRow>();
  for (const row of rows) {
    const key = alignToBucketStart(new Date(row.timestamp), granularity).getTime();
    bucketMap.set(key, row);
  }

  const stepMs =
    granularity === '5m'
      ? 5 * 60 * 1000
      : granularity === 'hour'
        ? 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;

  const series: TimeseriesBucket[] = [];
  const cursor = alignToBucketStart(startDate, granularity).getTime();
  const limitTs = alignToBucketStart(endDate, granularity).getTime();

  for (let ts = cursor; ts <= limitTs; ts += stepMs) {
    const existing = bucketMap.get(ts);
    const slotDate = new Date(ts);
    series.push({
      bucket: existing?.bucket ?? formatUtcBucket(slotDate, granularity),
      timestamp: slotDate.toISOString(),
      total: existing?.total ?? 0,
      errors: existing?.errors ?? 0,
      warnings: existing?.warnings ?? 0,
      info: existing?.info ?? 0,
    });
  }

  return {
    range,
    granularity,
    series,
  };
}

interface AppLogAggRow {
  _id: {
    applicationId: mongoose.Types.ObjectId | null;
    service: string;
    environment: string;
  };
  totalLogs: number;
  warnCount: number;
  errorCount: number;
  criticalCount: number;
  recentCriticalCount: number;
  sampleLogsCount: number;
  lastLogAt: Date | null;
}

function deriveHealth(
  totalLogs: number,
  errorRate: number,
  recentCriticalCount: number
): {
  healthStatus: HealthStatus;
  healthScore: number;
  healthReason: string;
} {
  if (recentCriticalCount > 0 || errorRate > 15) {
    const reason =
      recentCriticalCount > 0
        ? `${recentCriticalCount} recent CRITICAL event${recentCriticalCount > 1 ? 's' : ''}`
        : `High error rate (${errorRate}%)`;
    return {
      healthStatus: 'critical',
      healthScore: Math.max(
        5,
        Math.round(100 - errorRate * 2 - recentCriticalCount * 20)
      ),
      healthReason: reason,
    };
  }

  if (errorRate >= 5) {
    return {
      healthStatus: 'degraded',
      healthScore: Math.max(40, Math.round(100 - errorRate * 2.5)),
      healthReason: `Elevated error rate (${errorRate}%)`,
    };
  }

  return {
    healthStatus: 'healthy',
    healthScore:
      totalLogs === 0 ? 100 : Math.max(80, Math.round(100 - errorRate * 2)),
    healthReason:
      totalLogs === 0
        ? 'No events in selected window'
        : `Nominal (${errorRate}% error rate)`,
  };
}

export async function getApplicationHealthStats(
  filters: AnalyticsFilterInput = {}
): Promise<AnalyticsApplicationsResult> {
  const range = normalizeRange(filters.range);
  const { startDate, endDate } = resolveRangeWindow(range);
  const matchStage = buildAnalyticsMatchStage({
    startDate,
    endDate,
    applicationId: filters.applicationId,
  });

  const recentCriticalCutoff = new Date(endDate.getTime() - 60 * 60 * 1000);

  const appQuery: Record<string, unknown> = {};
  if (filters.applicationId && filters.applicationId !== 'ALL') {
    appQuery._id = new mongoose.Types.ObjectId(filters.applicationId);
  }

  const [registeredApps, aggRows] = await Promise.all([
    Application.find(appQuery)
      .select('name environment isActive apiKeyPrefix createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    Log.aggregate<AppLogAggRow>([
      { $match: matchStage },
      {
        $group: {
          _id: {
            applicationId: { $ifNull: ['$applicationId', null] },
            service: '$service',
            environment: '$environment',
          },
          totalLogs: { $sum: 1 },
          warnCount: {
            $sum: { $cond: [{ $eq: ['$level', 'WARN'] }, 1, 0] },
          },
          errorCount: {
            $sum: { $cond: [{ $eq: ['$level', 'ERROR'] }, 1, 0] },
          },
          criticalCount: {
            $sum: { $cond: [{ $eq: ['$level', 'CRITICAL'] }, 1, 0] },
          },
          recentCriticalCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$level', 'CRITICAL'] },
                    { $gte: ['$timestamp', recentCriticalCutoff] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          sampleLogsCount: {
            $sum: {
              $cond: [{ $eq: ['$metadata.isSample', true] }, 1, 0],
            },
          },
          lastLogAt: { $max: '$timestamp' },
        },
      },
    ]),
  ]);

  const statsByAppId = new Map<
    string,
    {
      totalLogs: number;
      warnCount: number;
      errorCount: number;
      criticalCount: number;
      recentCriticalCount: number;
      sampleLogsCount: number;
      lastLogAt: Date | null;
    }
  >();

  const unlinkedRows: AppLogAggRow[] = [];

  for (const row of aggRows) {
    if (row._id.applicationId) {
      const key = String(row._id.applicationId);
      const prev = statsByAppId.get(key);
      if (!prev) {
        statsByAppId.set(key, {
          totalLogs: row.totalLogs,
          warnCount: row.warnCount,
          errorCount: row.errorCount,
          criticalCount: row.criticalCount,
          recentCriticalCount: row.recentCriticalCount,
          sampleLogsCount: row.sampleLogsCount,
          lastLogAt: row.lastLogAt,
        });
      } else {
        prev.totalLogs += row.totalLogs;
        prev.warnCount += row.warnCount;
        prev.errorCount += row.errorCount;
        prev.criticalCount += row.criticalCount;
        prev.recentCriticalCount += row.recentCriticalCount;
        prev.sampleLogsCount += row.sampleLogsCount;
        if (
          row.lastLogAt &&
          (!prev.lastLogAt || row.lastLogAt > prev.lastLogAt)
        ) {
          prev.lastLogAt = row.lastLogAt;
        }
      }
    } else {
      unlinkedRows.push(row);
    }
  }

  const results: ApplicationHealthStat[] = registeredApps.map((app) => {
    const stat = statsByAppId.get(app._id.toString()) ?? {
      totalLogs: 0,
      warnCount: 0,
      errorCount: 0,
      criticalCount: 0,
      recentCriticalCount: 0,
      sampleLogsCount: 0,
      lastLogAt: null,
    };

    const combinedErrors = stat.errorCount + stat.criticalCount;
    const errorRate =
      stat.totalLogs > 0
        ? Number(((combinedErrors / stat.totalLogs) * 100).toFixed(2))
        : 0;
    const health = deriveHealth(
      stat.totalLogs,
      errorRate,
      stat.recentCriticalCount
    );

    return {
      id: app._id.toString(),
      name: app.name,
      environment: app.environment,
      isActive: app.isActive,
      isRegistered: true,
      apiKeyPrefix: app.apiKeyPrefix,
      totalLogs: stat.totalLogs,
      errorCount: stat.errorCount,
      warnCount: stat.warnCount,
      criticalCount: stat.criticalCount,
      sampleLogsCount: stat.sampleLogsCount,
      errorRate,
      healthStatus: health.healthStatus,
      healthScore: health.healthScore,
      healthReason: health.healthReason,
      lastLogAt: stat.lastLogAt ? new Date(stat.lastLogAt).toISOString() : null,
    };
  });

  if (!filters.applicationId || filters.applicationId === 'ALL') {
    for (const row of unlinkedRows) {
      const combinedErrors = row.errorCount + row.criticalCount;
      const errorRate =
        row.totalLogs > 0
          ? Number(((combinedErrors / row.totalLogs) * 100).toFixed(2))
          : 0;
      const health = deriveHealth(
        row.totalLogs,
        errorRate,
        row.recentCriticalCount
      );

      results.push({
        id: `service:${row._id.service}:${row._id.environment}`,
        name: row._id.service,
        environment: row._id.environment || 'production',
        isActive: true,
        isRegistered: false,
        totalLogs: row.totalLogs,
        errorCount: row.errorCount,
        warnCount: row.warnCount,
        criticalCount: row.criticalCount,
        sampleLogsCount: row.sampleLogsCount,
        errorRate,
        healthStatus: health.healthStatus,
        healthScore: health.healthScore,
        healthReason: health.healthReason,
        lastLogAt: row.lastLogAt ? new Date(row.lastLogAt).toISOString() : null,
      });
    }
  }

  results.sort((a, b) => b.totalLogs - a.totalLogs);

  return {
    range,
    applications: results,
  };
}

export async function getRecentActivity(
  filters: AnalyticsFilterInput & { limit?: number } = {}
) {
  const range = normalizeRange(filters.range);
  const { startDate, endDate } = resolveRangeWindow(range);
  const matchStage = buildAnalyticsMatchStage({
    startDate,
    endDate,
    applicationId: filters.applicationId,
  });

  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 15));

  const logs = await Log.find(matchStage)
    .select('applicationId service environment level message traceId metadata timestamp')
    .populate('applicationId', 'name environment apiKeyPrefix')
    .sort({ timestamp: -1 })
    .limit(limit)
    .lean();

  return {
    range,
    logs,
  };
}
