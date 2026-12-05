import React, { useEffect, useState } from 'react';
import { Check, Copy, FileJson, Hash, Server, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import type { LogItem } from '../../types/log';
import { SeverityBadge } from '../ui/SeverityBadge';

interface LogDetailDrawerProps {
  log: LogItem | null;
  onClose: () => void;
}

export const LogDetailDrawer: React.FC<LogDetailDrawerProps> = ({
  log,
  onClose,
}) => {
  const toast = useToast();
  const [copiedMetadata, setCopiedMetadata] = useState(false);
  const [copiedFull, setCopiedFull] = useState(false);

  useEffect(() => {
    if (!log) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [log, onClose]);

  if (!log) {
    return null;
  }

  const appName =
    log.applicationId &&
    typeof log.applicationId === 'object' &&
    'name' in log.applicationId
      ? log.applicationId.name
      : log.service;

  const isSample = Boolean(log.metadata?.isSample);
  const formattedMetadata = JSON.stringify(log.metadata ?? {}, null, 2);
  const formattedFullJson = JSON.stringify(log, null, 2);

  const handleCopy = async (
    text: string,
    target: 'metadata' | 'full',
    label: string
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === 'metadata') {
        setCopiedMetadata(true);
        setTimeout(() => setCopiedMetadata(false), 2000);
      } else {
        setCopiedFull(true);
        setTimeout(() => setCopiedFull(false), 2000);
      }
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.error('Unable to copy to clipboard.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Log entry details"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0d1322]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge level={log.level} />
              {isSample && (
                <span className="rounded border border-indigo-400/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-indigo-600 dark:text-indigo-300">
                  SAMPLE DATA
                </span>
              )}
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {new Date(log.timestamp).toISOString()}
              </span>
            </div>
            <p className="mt-1.5 truncate font-mono text-[11px] text-slate-400 dark:text-slate-500">
              ID: {log._id}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close log details"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Full Message */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Log Message
            </h3>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-slate-900 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-100">
              {log.message}
            </div>
          </div>

          {/* Core Attributes */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Telemetry Context
            </h3>
            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs dark:border-slate-800 dark:bg-[#090d16] sm:grid-cols-2">
              <div>
                <dt className="flex items-center gap-1 text-[10px] uppercase text-slate-500 dark:text-slate-400">
                  <Server className="h-3 w-3" />
                  <span>Application</span>
                </dt>
                <dd className="mt-1 font-semibold text-blue-700 dark:text-blue-300">
                  {appName}
                </dd>
              </div>

              <div>
                <dt className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                  Service
                </dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                  {log.service}
                </dd>
              </div>

              <div>
                <dt className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                  Environment
                </dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                  {log.environment || 'production'}
                </dd>
              </div>

              <div>
                <dt className="flex items-center gap-1 text-[10px] uppercase text-slate-500 dark:text-slate-400">
                  <Hash className="h-3 w-3" />
                  <span>Trace ID</span>
                </dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                  {log.traceId || '—'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Structured Metadata JSON Inspector */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <FileJson className="h-3.5 w-3.5 text-emerald-500" />
                <span>Metadata Inspector</span>
              </h3>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(formattedMetadata, 'metadata', 'Metadata JSON')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copiedMetadata ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy Metadata</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(formattedFullJson, 'full', 'Full log JSON')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-600/10 px-2.5 py-1 text-[11px] font-medium text-blue-700 transition hover:bg-blue-600/20 dark:text-blue-300"
                >
                  {copiedFull ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span>Copied JSON</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy Full JSON</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-400">
              {formattedMetadata}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
};
