import React, { useEffect, useState } from 'react';
import { Calendar, Filter, RotateCcw, Search } from 'lucide-react';
import type {
  Application,
  ApplicationEnvironment,
  LogLevel,
} from '../../types/log';

const SEVERITY_OPTIONS: Array<{
  level: LogLevel;
  activeClass: string;
}> = [
  {
    level: 'DEBUG',
    activeClass:
      'border-slate-500/40 bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
  {
    level: 'INFO',
    activeClass:
      'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  {
    level: 'WARN',
    activeClass:
      'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  {
    level: 'ERROR',
    activeClass:
      'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300',
  },
  {
    level: 'CRITICAL',
    activeClass:
      'border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300',
  },
];

const ENVIRONMENTS: Array<ApplicationEnvironment | 'ALL'> = [
  'ALL',
  'production',
  'staging',
  'development',
  'testing',
];

export interface LogFilterState {
  search: string;
  levels: LogLevel[];
  applicationId: string;
  environment: string;
  from: string;
  to: string;
}

interface LogFilterBarProps {
  filters: LogFilterState;
  applications: Application[];
  onChange: (next: LogFilterState) => void;
  onReset: () => void;
}

export const LogFilterBar: React.FC<LogFilterBarProps> = ({
  filters,
  applications,
  onChange,
  onReset,
}) => {
  const [searchDraft, setSearchDraft] = useState(filters.search);

  useEffect(() => {
    setSearchDraft(filters.search);
  }, [filters.search]);

  useEffect(() => {
    if (searchDraft === filters.search) return;
    const timer = setTimeout(() => {
      onChange({ ...filters, search: searchDraft });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchDraft, filters, onChange]);

  const toggleLevel = (level: LogLevel) => {
    const exists = filters.levels.includes(level);
    const nextLevels = exists
      ? filters.levels.filter((item) => item !== level)
      : [...filters.levels, level];
    onChange({ ...filters, levels: nextLevels });
  };

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    filters.levels.length > 0 ||
    filters.applicationId !== 'ALL' ||
    filters.environment !== 'ALL' ||
    Boolean(filters.from) ||
    Boolean(filters.to);

  return (
    <section
      aria-label="Log filters"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111726] lg:p-5"
    >
      {/* Top Row: Search, App, Environment, Reset */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            aria-label="Search logs"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Search message, service, or traceId..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pr-4 pl-9 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100 dark:placeholder-slate-500"
          />
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by application"
            value={filters.applicationId}
            onChange={(event) =>
              onChange({ ...filters, applicationId: event.target.value })
            }
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          >
            <option value="ALL">All Applications</option>
            {applications.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name} ({app.environment})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by environment"
            value={filters.environment}
            onChange={(event) =>
              onChange({ ...filters, environment: event.target.value })
            }
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          >
            {ENVIRONMENTS.map((env) => (
              <option key={env} value={env}>
                {env === 'ALL' ? 'All Envs' : env}
              </option>
            ))}
          </select>
        </div>

        <div className="flex md:col-span-2 md:justify-end">
          <button
            type="button"
            onClick={() => {
              setSearchDraft('');
              onReset();
            }}
            disabled={!hasActiveFilters}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>

      {/* Bottom Row: Severity Multi-Pills & Date Range */}
      <div className="flex flex-col justify-between gap-3 border-t border-slate-200 pt-3.5 dark:border-slate-800 xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Filter className="h-3.5 w-3.5" />
            <span>Severity</span>
          </span>

          <button
            type="button"
            onClick={() => onChange({ ...filters, levels: [] })}
            className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
              filters.levels.length === 0
                ? 'border-blue-500/40 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            ALL
          </button>

          {SEVERITY_OPTIONS.map((item) => {
            const active = filters.levels.includes(item.level);
            return (
              <button
                key={item.level}
                type="button"
                aria-pressed={active}
                onClick={() => toggleLevel(item.level)}
                className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                  active
                    ? item.activeClass
                    : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {item.level}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Calendar className="h-3.5 w-3.5" />
            <span>Range</span>
          </span>

          <input
            type="datetime-local"
            aria-label="From timestamp"
            value={filters.from}
            onChange={(event) =>
              onChange({ ...filters, from: event.target.value })
            }
            className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="datetime-local"
            aria-label="To timestamp"
            value={filters.to}
            onChange={(event) =>
              onChange({ ...filters, to: event.target.value })
            }
            className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          />
        </div>
      </div>
    </section>
  );
};
