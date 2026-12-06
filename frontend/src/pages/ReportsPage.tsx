import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { applicationsApi } from '../api/applications';
import { reportsApi, type ExportFormat } from '../api/reports';
import { ErrorState } from '../components/ui/ErrorState';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { Skeleton } from '../components/ui/Skeleton';
import { useToast } from '../context/ToastContext';
import type { ExportPreviewResponse } from '../types/alert';
import type {
  Application,
  ApplicationEnvironment,
  LogLevel,
} from '../types/log';

const LEVELS: Array<LogLevel | 'ALL'> = [
  'ALL',
  'DEBUG',
  'INFO',
  'WARN',
  'ERROR',
  'CRITICAL',
];

const ENVIRONMENTS: Array<ApplicationEnvironment | 'ALL'> = [
  'ALL',
  'production',
  'staging',
  'development',
  'testing',
];

function toIsoOrUndefined(localVal: string): string | undefined {
  if (!localVal) return undefined;
  const d = new Date(localVal);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export const ReportsPage: React.FC = () => {
  const toast = useToast();

  const [applications, setApplications] = useState<Application[]>([]);
  const [applicationId, setApplicationId] = useState('ALL');
  const [environment, setEnvironment] = useState('ALL');
  const [level, setLevel] = useState('ALL');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [preview, setPreview] = useState<ExportPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [downloadingFormat, setDownloadingFormat] =
    useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applicationsApi
      .list()
      .then((res) => setApplications(res.applications))
      .catch(() => undefined);
  }, []);

  const fetchPreview = useCallback(async () => {
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await reportsApi.preview({
        applicationId,
        environment,
        level,
        search,
        from: toIsoOrUndefined(from),
        to: toIsoOrUndefined(to),
      });
      setPreview(res);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load export preview summary.'
      );
    } finally {
      setLoadingPreview(false);
    }
  }, [applicationId, environment, level, search, from, to]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPreview();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchPreview]);

  const handleReset = () => {
    setApplicationId('ALL');
    setEnvironment('ALL');
    setLevel('ALL');
    setSearch('');
    setFrom('');
    setTo('');
  };

  const handleDownload = async (format: ExportFormat) => {
    setDownloadingFormat(format);
    try {
      const result = await reportsApi.downloadExport(format, {
        applicationId,
        environment,
        level,
        search,
        from: toIsoOrUndefined(from),
        to: toIsoOrUndefined(to),
      });
      toast.success(`Downloaded ${result.filename}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : `Failed to export ${format}.`
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <div className="space-y-6 p-4 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Analytics &amp; Log Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Filter telemetry records, preview matching counts, and export audit-ready CSV or JSON bundles
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchPreview()}
          disabled={loadingPreview}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-[#111726] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw
            className={`h-4 w-4 ${loadingPreview ? 'animate-spin' : ''}`}
          />
          <span>Refresh Preview</span>
        </button>
      </div>

      {/* Filter Criteria */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Export Filter Criteria
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="export-app"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Application
            </label>
            <select
              id="export-app"
              value={applicationId}
              onChange={(event) => setApplicationId(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            >
              <option value="ALL">All Applications</option>
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name} ({app.environment})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="export-env"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Environment
            </label>
            <select
              id="export-env"
              value={environment}
              onChange={(event) => setEnvironment(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            >
              {ENVIRONMENTS.map((env) => (
                <option key={env} value={env}>
                  {env === 'ALL' ? 'All Environments' : env}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="export-level"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Severity Level
            </label>
            <select
              id="export-level"
              value={level}
              onChange={(event) => setLevel(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl === 'ALL' ? 'All Severities' : lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="export-search"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Keyword / Trace ID
            </label>
            <input
              id="export-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Optional search filter..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="export-from"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              From Timestamp
            </label>
            <input
              id="export-from"
              type="datetime-local"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="export-to"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              To Timestamp
            </label>
            <input
              id="export-to"
              type="datetime-local"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* Preview & Download */}
      {error ? (
        <ErrorState
          title="Export preview failed"
          message={error}
          onRetry={() => void fetchPreview()}
        />
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Matching Telemetry Summary
              </p>

              {loadingPreview && !preview ? (
                <Skeleton className="h-9 w-40" />
              ) : (
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                    {preview?.totalCount.toLocaleString() ?? 0}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    matching log records (up to 5,000 exported per bundle)
                  </span>
                </div>
              )}

              {preview && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(
                    ['DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL'] as LogLevel[]
                  ).map((lvl) => (
                    <div
                      key={lvl}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-[#090d16]"
                    >
                      <SeverityBadge level={lvl} />
                      <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {preview.severityCounts[lvl] ?? 0}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={
                  downloadingFormat !== null || (preview?.totalCount ?? 0) === 0
                }
                onClick={() => void handleDownload('csv')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>
                  {downloadingFormat === 'csv'
                    ? 'Exporting CSV...'
                    : 'Download CSV'}
                </span>
                <Download className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                disabled={
                  downloadingFormat !== null || (preview?.totalCount ?? 0) === 0
                }
                onClick={() => void handleDownload('json')}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileJson className="h-4 w-4" />
                <span>
                  {downloadingFormat === 'json'
                    ? 'Exporting JSON...'
                    : 'Download JSON'}
                </span>
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
