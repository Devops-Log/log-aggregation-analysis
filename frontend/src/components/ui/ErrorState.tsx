import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try Again',
  className = '',
}) => {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/70 px-6 py-10 text-center dark:border-red-500/30 dark:bg-red-950/20 ${className}`}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-red-200 bg-red-100 text-red-600 dark:border-red-500/30 dark:bg-red-900/40 dark:text-red-400">
        <AlertCircle className="h-5 w-5" />
      </div>

      <h3 className="text-sm font-semibold text-red-800 dark:text-red-300">
        {title}
      </h3>

      <p className="mt-1 max-w-md text-xs leading-relaxed text-red-700/90 dark:text-red-300/80">
        {message}
      </p>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 shadow-sm transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500/40 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-900/50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
};
