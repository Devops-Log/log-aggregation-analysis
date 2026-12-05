import type { LogItem, LogLevel } from './log';

export type AnalyticsRange = '1h' | '24h' | '7d' | '30d';

export interface AnalyticsQueryParams {
  range?: AnalyticsRange;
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

export interface AnalyticsSummaryResponse {
  success?: boolean;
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

export interface TimeseriesBucket {
  bucket: string;
  timestamp: string;
  total: number;
  errors: number;
  warnings: number;
  info: number;
}

export interface AnalyticsTimeseriesResponse {
  success?: boolean;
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

export interface AnalyticsApplicationsResponse {
  success?: boolean;
  range: AnalyticsRange;
  applications: ApplicationHealthStat[];
}

export interface RecentActivityResponse {
  success?: boolean;
  range: AnalyticsRange;
  logs: LogItem[];
}
