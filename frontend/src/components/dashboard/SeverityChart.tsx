import React, { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import type { SeverityBreakdownItem } from '../../types/analytics';
import type { LogLevel } from '../../types/log';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';

const SEVERITY_COLORS: Record<LogLevel, string> = {
  DEBUG: '#64748b',
  INFO: '#10b981',
  WARN: '#f59e0b',
  ERROR: '#ef4444',
  CRITICAL: '#a855f7',
};

interface SeverityChartProps {
  breakdown: SeverityBreakdownItem[];
  loading: boolean;
}

export const SeverityChart: React.FC<SeverityChartProps> = React.memo(({
  breakdown,
  loading,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const { total, nonZero } = useMemo(
    () => ({
      total: breakdown.reduce((sum, item) => sum + item.count, 0),
      nonZero: breakdown.filter((item) => item.count > 0),
    }),
    [breakdown]
  );

  const tooltipStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: '#0d1322',
        borderColor: '#334155',
        borderRadius: '12px',
        color: '#f8fafc',
        fontSize: '12px',
      }
    : {
        backgroundColor: '#ffffff',
        borderColor: '#cbd5e1',
        borderRadius: '12px',
        color: '#0f172a',
        fontSize: '12px',
      };

  return (
    <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Severity Distribution
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Breakdown across DEBUG, INFO, WARN, ERROR, and CRITICAL
        </p>
      </div>

      {loading && breakdown.length === 0 ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : total === 0 ? (
        <EmptyState
          title="No severity data"
          description="No log events found in the selected time range."
          className="h-64 py-6"
        />
      ) : (
        <div className="space-y-4">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={nonZero}
                  dataKey="count"
                  nameKey="level"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                  stroke="none"
                >
                  {nonZero.map((entry) => (
                    <Cell
                      key={entry.level}
                      fill={SEVERITY_COLORS[entry.level]}
                    />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            {breakdown.map((item) => {
              const pct =
                total > 0 ? ((item.count / total) * 100).toFixed(1) : '0.0';
              return (
                <div
                  key={item.level}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] dark:bg-[#090d16]"
                >
                  <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: SEVERITY_COLORS[item.level] }}
                    />
                    <span>{item.level}</span>
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {item.count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
});
