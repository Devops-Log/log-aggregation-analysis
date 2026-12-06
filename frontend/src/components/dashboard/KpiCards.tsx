import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Database,
  Server,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AnalyticsSummaryResponse } from '../../types/analytics';
import { SkeletonCard } from '../ui/Skeleton';

interface KpiCardsProps {
  summary: AnalyticsSummaryResponse | null;
  loading: boolean;
}

export const KpiCards: React.FC<KpiCardsProps> = React.memo(({ summary, loading }) => {
  if (loading && !summary) {
    return (
      <section
        aria-label="Loading overview metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </section>
    );
  }

  const totalErrors = summary
    ? summary.errorCount + summary.criticalCount
    : 0;
  const spike = summary?.spikeSummary;

  const errorRateColor =
    !summary || summary.errorRate < 5
      ? 'text-emerald-600 dark:text-emerald-400'
      : summary.errorRate <= 15
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-red-600 dark:text-red-400';

  const cards = [
    {
      id: 'total-logs',
      title: 'Total Logs',
      value: summary ? summary.totalLogs.toLocaleString() : '—',
      subtitle:
        summary && summary.sampleLogsCount > 0
          ? `${summary.sampleLogsCount.toLocaleString()} sample included`
          : `Window: ${summary?.range ?? '24h'}`,
      badge:
        summary && summary.sampleLogsCount > 0
          ? {
              label: 'Includes Sample',
              classes:
                'border-indigo-400/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
            }
          : null,
      icon: Database,
      color: 'text-blue-600 dark:text-blue-400',
      iconBg: 'bg-blue-500/10 border-blue-500/20',
    },
    {
      id: 'error-rate',
      title: 'Error Rate',
      value: summary ? `${summary.errorRate}%` : '—',
      subtitle: `${totalErrors.toLocaleString()} ERROR + CRITICAL`,
      badge: spike
        ? {
            label: spike.isSpike
              ? `Spike +${spike.deltaPercent}%`
              : spike.deltaPercent > 0
                ? `+${spike.deltaPercent}% trend`
                : `${spike.deltaPercent}% trend`,
            classes: spike.isSpike
              ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
              : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
            trendIcon: spike.deltaPercent > 0 ? TrendingUp : TrendingDown,
          }
        : null,
      icon: AlertTriangle,
      color: errorRateColor,
      iconBg: 'bg-amber-500/10 border-amber-500/20',
    },
    {
      id: 'critical-alerts',
      title: 'Critical Alerts',
      value: summary ? summary.criticalCount.toLocaleString() : '—',
      subtitle: `${summary?.warnCount.toLocaleString() ?? 0} warnings in window`,
      badge: summary
        ? {
            label: summary.criticalCount > 0 ? 'Action Required' : 'Nominal',
            classes:
              summary.criticalCount > 0
                ? 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
          }
        : null,
      icon: AlertOctagon,
      color: 'text-purple-600 dark:text-purple-400',
      iconBg: 'bg-purple-500/10 border-purple-500/20',
    },
    {
      id: 'active-apps',
      title: 'Active Applications',
      value: summary ? summary.activeApplications.toLocaleString() : '—',
      subtitle: `${summary?.totalApplications ?? 0} registered · ${summary?.activeServicesCount ?? 0} services`,
      badge: summary
        ? {
            label:
              summary.activeApplications > 0 ? 'Keys Active' : 'No Apps Yet',
            classes:
              summary.activeApplications > 0
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
          }
        : null,
      icon: Server,
      color: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-500/10 border-emerald-500/20',
    },
  ];

  return (
    <section
      aria-label="Overview KPIs"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        const TrendIcon = card.badge && 'trendIcon' in card.badge
          ? card.badge.trendIcon
          : undefined;

        return (
          <article
            key={card.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 dark:border-slate-800 dark:bg-[#111726] dark:hover:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.title}
              </span>
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${card.iconBg} ${card.color}`}
              >
                <Icon className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-4 flex items-baseline justify-between gap-2">
              <span
                className={`font-mono text-3xl font-extrabold tracking-tight ${card.color}`}
              >
                {card.value}
              </span>

              {card.badge && (
                <span
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${card.badge.classes}`}
                >
                  {TrendIcon && <TrendIcon className="h-3 w-3 shrink-0" />}
                  <span>{card.badge.label}</span>
                </span>
              )}
            </div>

            <p className="mt-2 truncate font-mono text-xs text-slate-500 dark:text-slate-400">
              {card.subtitle}
            </p>
          </article>
        );
      })}
    </section>
  );
});
