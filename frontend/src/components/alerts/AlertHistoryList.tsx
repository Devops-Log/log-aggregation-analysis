import React from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import type { AlertEvent, AlertEventStatus } from '../../types/alert';
import type { PaginationMetadata } from '../../types/log';
import { EmptyState } from '../ui/EmptyState';
import { SeverityBadge } from '../ui/SeverityBadge';
import { SkeletonTable } from '../ui/Skeleton';

const STATUS_BADGES: Record<AlertEventStatus, { label: string; classes: string }> =
  {
    open: {
      label: 'Open',
      classes:
        'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400',
    },
    acknowledged: {
      label: 'Acknowledged',
      classes:
        'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    },
    resolved: {
      label: 'Resolved',
      classes:
        'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    },
  };

interface AlertHistoryListProps {
  events: AlertEvent[];
  pagination: PaginationMetadata;
  loading: boolean;
  busyId: string | null;
  onAcknowledge: (eventId: string) => void;
  onResolve: (eventId: string) => void;
  onPageChange: (page: number) => void;
}

export const AlertHistoryList: React.FC<AlertHistoryListProps> = ({
  events,
  pagination,
  loading,
  busyId,
  onAcknowledge,
  onResolve,
  onPageChange,
}) => {
  if (loading && events.length === 0) {
    return <SkeletonTable rows={6} columns={5} />;
  }

  if (events.length === 0) {
    return (
      <EmptyState
        title="No alert events recorded"
        description="Triggered threshold incidents will appear here for acknowledgement and resolution."
        icon={<ShieldAlert className="h-6 w-6 text-blue-500" />}
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111726]">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
          <thead className="border-b border-slate-200 bg-slate-100 font-mono text-[10px] uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-[#0d1322] dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Triggered</th>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Rule &amp; Details</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
            {events.map((evt) => {
              const statusBadge = STATUS_BADGES[evt.status];
              const busy = busyId === evt._id;

              return (
                <tr
                  key={evt._id}
                  className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-slate-500 dark:text-slate-400">
                    {new Date(evt.triggeredAt).toLocaleString()}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5">
                    <SeverityBadge level={evt.severity} />
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${statusBadge.classes}`}
                    >
                      {statusBadge.label}
                    </span>
                  </td>

                  <td className="max-w-lg px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {evt.ruleName}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300">
                        {evt.applicationName}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {evt.message}
                    </p>
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      {evt.status === 'open' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onAcknowledge(evt._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300"
                        >
                          <Check className="h-3 w-3" />
                          <span>Acknowledge</span>
                        </button>
                      )}

                      {evt.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onResolve(evt._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Resolve</span>
                        </button>
                      )}

                      {evt.status === 'resolved' && (
                        <span className="font-mono text-[11px] text-slate-400">
                          Closed
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <footer className="flex items-center justify-between border-t border-slate-200 px-4 py-3 font-mono text-xs text-slate-500 dark:border-slate-800">
        <span>
          Page{' '}
          <strong className="text-slate-900 dark:text-white">
            {pagination.page}
          </strong>{' '}
          of{' '}
          <strong className="text-slate-900 dark:text-white">
            {pagination.totalPages}
          </strong>{' '}
          ({pagination.total} total)
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!pagination.hasPrevPage}
            onClick={() => onPageChange(pagination.page - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            disabled={!pagination.hasNextPage}
            onClick={() => onPageChange(pagination.page + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
