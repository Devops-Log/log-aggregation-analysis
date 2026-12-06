import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';
import type { LogItem, PaginationMetadata } from '../../types/log';
import { SeverityBadge } from '../ui/SeverityBadge';

interface LogTableProps {
  logs: LogItem[];
  pagination: PaginationMetadata;
  sortOrder: 'asc' | 'desc';
  selectedLogId?: string | null;
  onToggleSortOrder: () => void;
  onSelectLog: (log: LogItem) => void;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function resolveAppName(log: LogItem): string {
  if (
    log.applicationId &&
    typeof log.applicationId === 'object' &&
    'name' in log.applicationId
  ) {
    return log.applicationId.name;
  }
  return log.service;
}

export const LogTable: React.FC<LogTableProps> = ({
  logs,
  pagination,
  sortOrder,
  selectedLogId,
  onToggleSortOrder,
  onSelectLog,
  onPageChange,
  onLimitChange,
}) => {
  const startEntry =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endEntry = Math.min(
    pagination.total,
    pagination.page * pagination.limit
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111726]">
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs text-slate-700 dark:text-slate-300">
          <thead className="border-b border-slate-200 bg-slate-100 text-[10px] uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-[#0d1322] dark:text-slate-400">
            <tr>
              <th className="w-44 px-4 py-3">
                <button
                  type="button"
                  onClick={onToggleSortOrder}
                  aria-label={`Sort by timestamp ${sortOrder === 'desc' ? 'ascending' : 'descending'}`}
                  className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider transition hover:text-blue-600 dark:hover:text-blue-400"
                >
                  <span>Timestamp</span>
                  {sortOrder === 'desc' ? (
                    <ArrowDown className="h-3.5 w-3.5 text-blue-500" />
                  ) : (
                    <ArrowUp className="h-3.5 w-3.5 text-blue-500" />
                  )}
                </button>
              </th>
              <th className="w-28 px-4 py-3">Severity</th>
              <th className="w-48 px-4 py-3">Source / Env</th>
              <th className="px-4 py-3">Message</th>
              <th className="w-14 px-4 py-3 text-center">Detail</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
            {logs.map((log) => {
              const isSelected = selectedLogId === log._id;
              const isSample = Boolean(log.metadata?.isSample);
              const sourceName = resolveAppName(log);

              return (
                <tr
                  key={log._id}
                  onClick={() => onSelectLog(log)}
                  tabIndex={0}
                  aria-label={`Inspect ${log.level} log from ${sourceName}`}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelectLog(log);
                    }
                  }}
                  className={`cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500 dark:text-slate-400">
                    {formatTimestamp(log.timestamp)}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3">
                    <SeverityBadge level={log.level} />
                  </td>

                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300">
                        {sourceName}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800/80 dark:text-slate-400">
                        {log.environment || 'production'}
                      </span>
                      {isSample && (
                        <span className="rounded border border-indigo-400/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-600 dark:text-indigo-300">
                          SAMPLE
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="max-w-xl px-4 py-3">
                    <div className="truncate text-slate-900 dark:text-slate-100">
                      {log.message}
                    </div>
                    {log.traceId && (
                      <span className="mt-0.5 inline-block text-[10px] text-slate-400 dark:text-slate-500">
                        trace: {log.traceId}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-center">
                    <Eye className="inline h-4 w-4 text-slate-400 transition group-hover:text-blue-500" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Server-side Pagination Footer */}
      <footer className="flex flex-col justify-between gap-3 border-t border-slate-200 px-4 py-3 font-mono text-xs text-slate-500 dark:border-slate-800 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Showing{' '}
            <strong className="text-slate-900 dark:text-white">
              {startEntry}–{endEntry}
            </strong>{' '}
            of{' '}
            <strong className="text-slate-900 dark:text-white">
              {pagination.total.toLocaleString()}
            </strong>
          </span>

          <label className="inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              aria-label="Rows per page"
              value={pagination.limit}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <span>
            Page{' '}
            <strong className="text-slate-900 dark:text-white">
              {pagination.page}
            </strong>{' '}
            of{' '}
            <strong className="text-slate-900 dark:text-white">
              {pagination.totalPages}
            </strong>
          </span>

          <button
            type="button"
            onClick={() => onPageChange(pagination.page - 1)}
            disabled={!pagination.hasPrevPage}
            aria-label="Previous page"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            onClick={() => onPageChange(pagination.page + 1)}
            disabled={!pagination.hasNextPage}
            aria-label="Next page"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
