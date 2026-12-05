import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, Sparkles, Terminal } from 'lucide-react';
import { applicationsApi } from '../api/applications';
import { logsApi } from '../api/logs';
import { LogDetailDrawer } from '../components/logs/LogDetailDrawer';
import {
  LogFilterBar,
  type LogFilterState,
} from '../components/logs/LogFilterBar';
import { LogTable } from '../components/logs/LogTable';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { SkeletonTable } from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  Application,
  LogItem,
  PaginationMetadata,
} from '../types/log';

const INITIAL_FILTERS: LogFilterState = {
  search: '',
  levels: [],
  applicationId: 'ALL',
  environment: 'ALL',
  from: '',
  to: '',
};

const INITIAL_PAGINATION: PaginationMetadata = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPrevPage: false,
};

function toIsoOrUndefined(localDateTime: string): string | undefined {
  if (!localDateTime) return undefined;
  const parsed = new Date(localDateTime);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

export const LogExplorerPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [applications, setApplications] = useState<Application[]>([]);
  const [filters, setFilters] = useState<LogFilterState>(() => ({
    ...INITIAL_FILTERS,
    applicationId: searchParams.get('applicationId') || 'ALL',
  }));

  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [logs, setLogs] = useState<LogItem[]>([]);
  const [pagination, setPagination] =
    useState<PaginationMetadata>(INITIAL_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<LogItem | null>(null);

  useEffect(() => {
    let active = true;
    applicationsApi
      .list()
      .then((res) => {
        if (active) {
          setApplications(res.applications);
        }
      })
      .catch(() => {
        // Non-blocking: filter still works with All Applications
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await logsApi.list({
        search: filters.search,
        applicationId: filters.applicationId,
        environment: filters.environment,
        level: filters.levels.length > 0 ? filters.levels.join(',') : 'ALL',
        from: toIsoOrUndefined(filters.from),
        to: toIsoOrUndefined(filters.to),
        sortBy: 'timestamp',
        sortOrder,
        page,
        limit,
      });

      setLogs(response.logs);
      setPagination(response.pagination);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to fetch log stream.'
      );
    } finally {
      setLoading(false);
    }
  }, [filters, sortOrder, page, limit]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const handleFiltersChange = useCallback(
    (next: LogFilterState) => {
      setFilters(next);
      setPage(1);

      if (next.applicationId && next.applicationId !== 'ALL') {
        setSearchParams({ applicationId: next.applicationId }, { replace: true });
      } else if (searchParams.has('applicationId')) {
        setSearchParams({}, { replace: true });
      }
    },
    [searchParams, setSearchParams]
  );

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
    if (searchParams.has('applicationId')) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleGenerateSamples = async () => {
    setSeeding(true);
    try {
      const targetAppId =
        filters.applicationId !== 'ALL' ? filters.applicationId : undefined;
      const res = await logsApi.seed({
        applicationId: targetAppId,
        count: 25,
      });
      toast.success(res.message);
      setPage(1);
      await fetchLogs();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to generate sample logs.'
      );
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 p-4 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Log Explorer
            </h1>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {pagination.total.toLocaleString()} events
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Search, filter, and inspect structured microservice logs in real time
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchLogs()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-[#111726] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleGenerateSamples()}
              disabled={seeding}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
            >
              <Sparkles
                className={`h-4 w-4 ${seeding ? 'animate-spin' : ''}`}
              />
              <span>
                {seeding
                  ? 'Generating...'
                  : filters.applicationId !== 'ALL'
                    ? 'Generate App Sample Logs'
                    : 'Generate Sample Logs'}
              </span>
            </button>
          )}
        </div>
      </div>

      <LogFilterBar
        filters={filters}
        applications={applications}
        onChange={handleFiltersChange}
        onReset={handleResetFilters}
      />

      {loading ? (
        <SkeletonTable rows={8} columns={5} />
      ) : error ? (
        <ErrorState
          title="Unable to load logs"
          message={error}
          onRetry={() => void fetchLogs()}
        />
      ) : logs.length === 0 ? (
        <EmptyState
          title="No matching log events"
          description="Try widening your date range, clearing severity filters, or ingesting new telemetry events."
          icon={<Terminal className="h-6 w-6 text-blue-500" />}
          action={{
            label: 'Reset Filters',
            onClick: handleResetFilters,
          }}
        />
      ) : (
        <LogTable
          logs={logs}
          pagination={pagination}
          sortOrder={sortOrder}
          selectedLogId={selectedLog?._id}
          onToggleSortOrder={() =>
            setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))
          }
          onSelectLog={(log) => setSelectedLog(log)}
          onPageChange={(nextPage) => setPage(nextPage)}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />
      )}

      <LogDetailDrawer
        log={selectedLog}
        onClose={() => setSelectedLog(null)}
      />
    </div>
  );
};
