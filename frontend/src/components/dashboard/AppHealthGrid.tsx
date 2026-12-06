import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Server,
} from 'lucide-react';
import type {
  ApplicationHealthStat,
  HealthStatus,
} from '../../types/analytics';
import { EmptyState } from '../ui/EmptyState';
import { SkeletonCard } from '../ui/Skeleton';

const HEALTH_BADGES: Record<
  HealthStatus,
  {
    label: string;
    classes: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  healthy: {
    label: 'Healthy',
    classes:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  degraded: {
    label: 'Degraded',
    classes:
      'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    icon: AlertTriangle,
  },
  critical: {
    label: 'Critical',
    classes:
      'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400',
    icon: AlertOctagon,
  },
};

interface AppHealthGridProps {
  applications: ApplicationHealthStat[];
  loading: boolean;
}

export const AppHealthGrid: React.FC<AppHealthGridProps> = React.memo(({
  applications,
  loading,
}) => {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Activity className="h-4.5 w-4.5 text-blue-500" />
            <span>Application Health Matrix</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Evidence-based health derived from window error rate and recent CRITICAL incidents
          </p>
        </div>

        <Link
          to="/applications"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 transition hover:text-blue-500 dark:text-blue-400"
        >
          <span>Manage Apps</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading && applications.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : applications.length === 0 ? (
        <EmptyState
          title="No applications reporting yet"
          description="Register an application or ingest telemetry to view live service health indicators."
          icon={<Server className="h-6 w-6 text-blue-500" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {applications.map((app) => {
            const badge = HEALTH_BADGES[app.healthStatus];
            const BadgeIcon = badge.icon;
            const targetUrl = app.isRegistered
              ? `/logs?applicationId=${app.id}`
              : '/logs';

            return (
              <Link
                key={app.id}
                to={targetUrl}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-blue-400/60 hover:bg-white dark:border-slate-800 dark:bg-[#090d16]/80 dark:hover:border-blue-500/40 dark:hover:bg-[#0d1322]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-mono text-sm font-bold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                      {app.name}
                    </h3>
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{app.environment}</span>
                      {!app.isRegistered && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                          unlinked
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${badge.classes}`}
                  >
                    <BadgeIcon className="h-3 w-3" />
                    <span>{badge.label}</span>
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 font-mono text-[11px] dark:border-slate-800">
                  <div>
                    <span className="block text-[10px] text-slate-500">
                      Volume
                    </span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {app.totalLogs.toLocaleString()}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">
                      Err Rate
                    </span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {app.errorRate}%
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">
                      Score
                    </span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {app.healthScore}/100
                    </strong>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">{app.healthReason}</span>
                  <span className="shrink-0">
                    {app.lastLogAt
                      ? new Date(app.lastLogAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })
                      : 'No logs'}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
});
