import React from 'react';
import {
  BellRing,
  Clock,
  Edit3,
  Mail,
  Power,
  Trash2,
} from 'lucide-react';
import type { AlertRule } from '../../types/alert';
import { EmptyState } from '../ui/EmptyState';
import { SeverityBadge } from '../ui/SeverityBadge';
import { SkeletonCard } from '../ui/Skeleton';

interface AlertRulesListProps {
  rules: AlertRule[];
  loading: boolean;
  isAdmin: boolean;
  busyId: string | null;
  onCreateClick: () => void;
  onEditClick: (rule: AlertRule) => void;
  onToggleRule: (rule: AlertRule) => void;
  onDeleteRule: (rule: AlertRule) => void;
}

function resolveAppLabel(rule: AlertRule): string {
  if (
    rule.applicationId &&
    typeof rule.applicationId === 'object' &&
    'name' in rule.applicationId
  ) {
    return `${rule.applicationId.name} (${rule.applicationId.environment})`;
  }
  return 'All Applications';
}

export const AlertRulesList: React.FC<AlertRulesListProps> = ({
  rules,
  loading,
  isAdmin,
  busyId,
  onCreateClick,
  onEditClick,
  onToggleRule,
  onDeleteRule,
}) => {
  if (loading && rules.length === 0) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (rules.length === 0) {
    return (
      <EmptyState
        title="No alert rules configured"
        description={
          isAdmin
            ? 'Create a threshold alert rule to automatically monitor error spikes across your services.'
            : 'No alert rules have been configured by an administrator yet.'
        }
        icon={<BellRing className="h-6 w-6 text-blue-500" />}
        action={
          isAdmin
            ? { label: 'Create Alert Rule', onClick: onCreateClick }
            : undefined
        }
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {rules.map((rule) => {
        const busy = busyId === rule._id;

        return (
          <article
            key={rule._id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 dark:border-slate-800 dark:bg-[#111726] dark:hover:border-slate-700"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                      {rule.name}
                    </h3>
                    <SeverityBadge level={rule.severity} />
                  </div>
                  <p className="mt-1 font-mono text-xs text-blue-700 dark:text-blue-400">
                    Scope: {resolveAppLabel(rule)}
                  </p>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    rule.isEnabled
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      rule.isEnabled ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  {rule.isEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>

              {rule.description && (
                <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {rule.description}
                </p>
              )}

              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-300">
                <p>
                  Trigger when{' '}
                  <strong className="text-slate-900 dark:text-white">
                    &ge; {rule.thresholdCount}
                  </strong>{' '}
                  {rule.severity} logs occur within{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {rule.windowMinutes}m
                  </strong>
                  {rule.keyword ? (
                    <>
                      {' '}
                      matching{' '}
                      <code className="rounded bg-slate-200 px-1 py-0.5 dark:bg-slate-800">
                        {rule.keyword}
                      </code>
                    </>
                  ) : null}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Cooldown: {rule.cooldownMinutes}m
                  </span>
                  {rule.notifyEmail && rule.notificationEmail && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" />
                      {rule.notificationEmail}
                    </span>
                  )}
                  <span>
                    Last fired:{' '}
                    {rule.lastTriggeredAt
                      ? new Date(rule.lastTriggeredAt).toLocaleString()
                      : 'Never'}
                  </span>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200 pt-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onEditClick(rule)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleRule(rule)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{rule.isEnabled ? 'Disable' : 'Enable'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDeleteRule(rule)}
                  aria-label={`Delete rule ${rule.name}`}
                  className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};
