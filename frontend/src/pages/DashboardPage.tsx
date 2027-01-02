import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Pause,
  Play,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { analyticsApi } from '../api/analytics';
import { applicationsApi } from '../api/applications';
import { AppComparisonChart } from '../components/dashboard/AppComparisonChart';
import { AppHealthGrid } from '../components/dashboard/AppHealthGrid';
import { KpiCards } from '../components/dashboard/KpiCards';
import { LogVolumeChart } from '../components/dashboard/LogVolumeChart';
import { RecentActivityTable } from '../components/dashboard/RecentActivityTable';
import { SeverityChart } from '../components/dashboard/SeverityChart';
import { ErrorState } from '../components/ui/ErrorState';
import {
  useLogStream,
  type StreamConnectionStatus,
} from '../hooks/useLogStream';
import type {
  AnalyticsRange,
  AnalyticsSummaryResponse,
  AnalyticsTimeseriesResponse,
  ApplicationHealthStat,
} from '../types/analytics';
import type { Application, LogItem } from '../types/log';

const RANGE_OPTIONS: AnalyticsRange[] = ['1h', '24h', '7d', '30d'];

const STREAM_STATUS_BADGE: Record<
  StreamConnectionStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  connected: {
    label: 'Live Connected',
    dotClass: 'bg-emerald-500 animate-pulse',
    badgeClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  reconnecting: {
    label: 'Reconnecting...',
    dotClass: 'bg-amber-500 animate-ping',
    badgeClass:
      'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  },
  paused: {
    label: 'Stream Paused',
    dotClass: 'bg-slate-400',
    badgeClass:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  disconnected: {
    label: 'Disconnected',
    dotClass: 'bg-red-500',
    badgeClass:
      'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400',
  },
};

export const DashboardPage: React.FC = () => {
  const [range, setRange] = useState<AnalyticsRange>('24h');
  const [selectedAppId, setSelectedAppId] = useState<string>('ALL');
  const [registeredApps, setRegisteredApps] = useState<Application[]>([]);

  const [summary, setSummary] = useState<AnalyticsSummaryResponse | null>(null);
  const [timeseries, setTimeseries] =
    useState<AnalyticsTimeseriesResponse | null>(null);
  const [appStats, setAppStats] = useState<ApplicationHealthStat[]>([]);
  const [recentLogs, setRecentLogs] = useState<LogItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    applicationsApi
      .list()
      .then((res) => {
        if (active) {
          setRegisteredApps(res.applications);
        }
      })
      .catch(() => {
        // Non-blocking: application selector defaults to All Applications
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = {
        range,
        applicationId: selectedAppId !== 'ALL' ? selectedAppId : undefined,
      };

      const [summaryRes, tsRes, appsRes, recentRes] = await Promise.all([
        analyticsApi.getSummary(params),
        analyticsApi.getTimeseries(params),
        analyticsApi.getApplications(params),
        analyticsApi.getRecentActivity({ ...params, limit: 15 }),
      ]);

      setSummary(summaryRes);
      setTimeseries(tsRes);
      setAppStats(appsRes.applications);
      setRecentLogs(recentRes.logs);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load observability analytics.'
      );
    } finally {
      setLoading(false);
    }
  }, [range, selectedAppId]);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  const handleIncomingLog = useCallback((incoming: LogItem) => {
    setSummary((prev) => {
      if (!prev) return prev;
      const nextTotal = prev.totalLogs + 1;
      const nextDebug = prev.debugCount + (incoming.level === 'DEBUG' ? 1 : 0);
      const nextInfo = prev.infoCount + (incoming.level === 'INFO' ? 1 : 0);
      const nextWarn = prev.warnCount + (incoming.level === 'WARN' ? 1 : 0);
      const nextError = prev.errorCount + (incoming.level === 'ERROR' ? 1 : 0);
      const nextCritical =
        prev.criticalCount + (incoming.level === 'CRITICAL' ? 1 : 0);
      const nextErrorRate = Number(
        (((nextError + nextCritical) / nextTotal) * 100).toFixed(2)
      );

      return {
        ...prev,
        totalLogs: nextTotal,
        debugCount: nextDebug,
        infoCount: nextInfo,
        warnCount: nextWarn,
        errorCount: nextError,
        criticalCount: nextCritical,
        errorRate: nextErrorRate,
        severityBreakdown: [
          { level: 'DEBUG', count: nextDebug },
          { level: 'INFO', count: nextInfo },
          { level: 'WARN', count: nextWarn },
          { level: 'ERROR', count: nextError },
          { level: 'CRITICAL', count: nextCritical },
        ],
      };
    });
  }, []);

  const {
    status: streamStatus,
    liveLogs,
    isPaused,
    togglePause,
    clearLiveLogs,
  } = useLogStream({
    applicationId: selectedAppId,
    enabled: true,
    onLogReceived: handleIncomingLog,
  });

  const handleManualRefresh = () => {
    clearLiveLogs();
    void fetchAnalytics();
  };

  const streamBadge = STREAM_STATUS_BADGE[streamStatus];

  return (
    <div className="space-y-6 p-4 lg:p-8">
      {/* Top Toolbar */}
      <header className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Observability Dashboard Newly Changed
            </h1>

            <span
              data-testid="live-stream-badge"
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs font-semibold ${streamBadge.badgeClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${streamBadge.dotClass}`} />
              <Radio className="h-3.5 w-3.5" />
              <span>{streamBadge.label}</span>
            </span>
          </div>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time MongoDB aggregations, service health indicators, and live SSE telemetry
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date-Range Selector */}
          <div
            role="group"
            aria-label="Time range"
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-[#111726]"
          >
            {RANGE_OPTIONS.map((option) => {
              const active = range === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRange(option)}
                  className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>

          {/* Application Filter */}
          <select
            aria-label="Filter dashboard by application"
            value={selectedAppId}
            onChange={(event) => {
              clearLiveLogs();
              setSelectedAppId(event.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 shadow-sm outline-none focus:border-blue-500 dark:border-slate-800 dark:bg-[#111726] dark:text-slate-200"
          >
            <option value="ALL">All Applications</option>
            {registeredApps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name} ({app.environment})
              </option>
            ))}
          </select>

          {/* Pause / Resume Live Stream */}
          <button
            type="button"
            onClick={togglePause}
            aria-label={isPaused ? 'Resume live stream' : 'Pause live stream'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111726] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-500" />
                <span>Resume Stream</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-amber-500" />
                <span>Pause Stream</span>
              </>
            )}
          </button>

          {/* Manual Refresh */}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Error State Banner */}
      {error && !summary ? (
        <ErrorState
          title="Unable to load dashboard analytics"
          message={error}
          onRetry={handleManualRefresh}
        />
      ) : (
        <>
          {error && (
            <ErrorState
              title="Partial refresh warning"
              message={error}
              onRetry={handleManualRefresh}
            />
          )}

          {/* Error Frequency Spike Alert */}
          {summary?.spikeSummary.isSpike && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-500/40 dark:bg-red-950/30 dark:text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <div>
                <p className="font-semibold">Error Frequency Spike Detected</p>
                <p className="mt-0.5 font-mono">{summary.spikeSummary.summary}</p>
              </div>
            </div>
          )}

          {/* Overview KPI Cards */}
          <KpiCards summary={summary} loading={loading} />

          {/* Time-Series + Severity Donut */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <LogVolumeChart
                series={timeseries?.series ?? []}
                granularity={timeseries?.granularity}
                loading={loading}
              />
            </div>

            <SeverityChart
              breakdown={summary?.severityBreakdown ?? []}
              loading={loading}
            />
          </section>

          {/* App Comparison + App Health Grid */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <div className="xl:col-span-2">
              <AppComparisonChart applications={appStats} loading={loading} />
            </div>

            <div className="xl:col-span-3">
              <AppHealthGrid applications={appStats} loading={loading} />
            </div>
          </section>

          {/* Live-Updating Recent Activity */}
          <RecentActivityTable
            recentLogs={recentLogs}
            liveLogs={liveLogs}
            loading={loading}
          />
        </>
      )}
    </div>
  );
};
