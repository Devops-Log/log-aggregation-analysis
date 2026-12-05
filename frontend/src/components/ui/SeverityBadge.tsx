import React from 'react';
import type { LogLevel } from '../../types/log';

const LEVEL_CLASSES: Record<LogLevel, string> = {
  DEBUG:
    'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:border-slate-600 dark:text-slate-300',
  INFO: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  WARN: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  ERROR:
    'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400',
  CRITICAL:
    'border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300',
};

interface SeverityBadgeProps {
  level: LogLevel;
  className?: string;
}

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({
  level,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${
        LEVEL_CLASSES[level] || LEVEL_CLASSES.INFO
      } ${className}`}
    >
      {level}
    </span>
  );
};
