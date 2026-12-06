import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Radio, Terminal } from 'lucide-react';
import type { LogItem } from '../../types/log';
import { EmptyState } from '../ui/EmptyState';
import { SeverityBadge } from '../ui/SeverityBadge';
import { SkeletonTable } from '../ui/Skeleton';

interface RecentActivityTableProps {
  recentLogs: LogItem[];
  liveLogs: LogItem[];
  loading: boolean;
}

function resolveSource(log: LogItem): string {
  if (
    log.applicationId &&
    typeof log.applicationId === 'object' &&
    'name' in log.applicationId
  ) {
    return log.applicationId.name;
  }
  return log.service;
}

export const RecentActivityTable: React.FC<RecentActivityTableProps> = React.memo(({
  recentLogs,
  liveLogs,
  loading,
}) => {
  const { mergedLogs, liveIdSet } = useMemo(() => {
    const liveIds = new Set(liveLogs.map((item) => item._id));
    const seen = new Set<string>();
    const combined: LogItem[] = [];

    for (const item of [...liveLogs, ...recentLogs]) {
      if (!item._id || seen.has(item._id)) continue;
      seen.add(item._id);
      combined.push(item);
      if (combined.length >= 15) break;
    }

    return { mergedLogs: combined, liveIdSet: liveIds };
  }, [liveLogs, recentLogs]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111726]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Terminal className="h-4.5 w-4.5 text-blue-500" />
            <span>Recent Activity Stream</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Latest ingested events with live SSE updates
          </p>
        </div>

        <Link
          to="/logs"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <span>Open Log Explorer</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading && mergedLogs.length === 0 ? (
        <div className="p-4">
          <SkeletonTable rows={5} columns={4} />
        </div>
      ) : mergedLogs.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="No recent activity"
            description="New logs ingested via X-API-Key or generated as samples will appear here automatically."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs text-slate-700 dark:text-slate-300">
            <thead className="border-b border-slate-200 bg-slate-100 text-[10px] uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-[#0d1322] dark:text-slate-400">
              <tr>
                <th className="w-40 px-4 py-3">Timestamp</th>
                <th className="w-28 px-4 py-3">Severity</th>
                <th className="w-44 px-4 py-3">Source</th>
                <th className="px-4 py-3">Message</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {mergedLogs.map((log) => {
                const isLive = liveIdSet.has(log._id);
                const isSample = Boolean(log.metadata?.isSample);
                const appId =
                  log.applicationId &&
                  typeof log.applicationId === 'object' &&
                  '_id' in log.applicationId
                    ? log.applicationId._id
                    : typeof log.applicationId === 'string'
                      ? log.applicationId
                      : null;

                const targetHref = appId
                  ? `/logs?applicationId=${appId}`
                  : '/logs';

                return (
                  <tr
                    key={log._id}
                    className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        {isLive && (
                          <span
                            title="Received via live SSE stream"
                            className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400"
                          >
                            <Radio className="h-2.5 w-2.5" />
                            LIVE
                          </span>
                        )}
                        <span>
                          {new Date(log.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                            hour12: false,
                          })}
                        </span>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <SeverityBadge level={log.level} />
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300">
                          {resolveSource(log)}
                        </span>
                        {isSample && (
                          <span className="rounded border border-indigo-400/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-600 dark:text-indigo-300">
                            SAMPLE
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="max-w-lg truncate px-4 py-3">
                      <Link
                        to={targetHref}
                        className="text-slate-900 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                      >
                        {log.message}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
});
