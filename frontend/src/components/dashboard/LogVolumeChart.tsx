import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import type { TimeseriesBucket } from '../../types/analytics';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';

interface LogVolumeChartProps {
  series: TimeseriesBucket[];
  granularity?: '5m' | 'hour' | 'day';
  loading: boolean;
}

const GRANULARITY_LABEL: Record<'5m' | 'hour' | 'day', string> = {
  '5m': '5-minute buckets',
  hour: 'Hourly buckets (UTC)',
  day: 'Daily buckets (UTC)',
};

export const LogVolumeChart: React.FC<LogVolumeChartProps> = React.memo(({
  series,
  granularity = 'hour',
  loading,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const axisColor = isDark ? '#64748b' : '#94a3b8';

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

  const hasAnyLogs = series.some((item) => item.total > 0);

  return (
    <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Log Volume &amp; Error Trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Throughput across connected sources ({GRANULARITY_LABEL[granularity]})
          </p>
        </div>
      </div>

      <div className="h-72 w-full">
        {loading && series.length === 0 ? (
          <Skeleton className="h-full w-full rounded-xl" />
        ) : !hasAnyLogs ? (
          <EmptyState
            title="No time-series events yet"
            description="Ingest logs or widen the selected date range to visualize throughput trends."
            className="h-full py-6"
          />
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={series}
              margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
            >
              <defs>
                <linearGradient id="clTotalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="clWarnGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="clErrorGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke={gridColor}
                strokeDasharray="3 3"
                vertical={false}
              />

              <XAxis
                dataKey="bucket"
                stroke={axisColor}
                tick={{ fill: axisColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />

              <YAxis
                stroke={axisColor}
                tick={{ fill: axisColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />

              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />

              <Area
                type="monotone"
                dataKey="total"
                name="Total Logs"
                stroke="#3b82f6"
                strokeWidth={2}
                fill="url(#clTotalGrad)"
              />
              <Area
                type="monotone"
                dataKey="warnings"
                name="Warnings"
                stroke="#f59e0b"
                strokeWidth={2}
                fill="url(#clWarnGrad)"
              />
              <Area
                type="monotone"
                dataKey="errors"
                name="Errors + Critical"
                stroke="#ef4444"
                strokeWidth={2}
                fill="url(#clErrorGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </article>
  );
});
