import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import type { ApplicationHealthStat } from '../../types/analytics';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';

interface AppComparisonChartProps {
  applications: ApplicationHealthStat[];
  loading: boolean;
}

export const AppComparisonChart: React.FC<AppComparisonChartProps> = React.memo(({
  applications,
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

  const chartData = useMemo(
    () =>
      applications.slice(0, 8).map((app) => ({
        name: app.name,
        healthy: Math.max(
          0,
          app.totalLogs - app.warnCount - app.errorCount - app.criticalCount
        ),
        warnings: app.warnCount,
        errors: app.errorCount + app.criticalCount,
        total: app.totalLogs,
      })),
    [applications]
  );

  const hasData = chartData.some((item) => item.total > 0);

  return (
    <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Application Volume Comparison
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Log throughput &amp; error burden across top services
        </p>
      </div>

      <div className="h-64 w-full">
        {loading && applications.length === 0 ? (
          <Skeleton className="h-full w-full rounded-xl" />
        ) : !hasData ? (
          <EmptyState
            title="No application volume yet"
            description="Ingest logs from registered applications to compare service throughput."
            className="h-full py-6"
          />
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                stroke={gridColor}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="name"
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
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: isDark ? '#1e293b' : '#f1f5f9' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              <Bar
                dataKey="healthy"
                name="INFO / DEBUG"
                stackId="a"
                fill="#10b981"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="warnings"
                name="WARN"
                stackId="a"
                fill="#f59e0b"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="errors"
                name="ERROR / CRITICAL"
                stackId="a"
                fill="#ef4444"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </article>
  );
});
