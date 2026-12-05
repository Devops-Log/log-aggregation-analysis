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
