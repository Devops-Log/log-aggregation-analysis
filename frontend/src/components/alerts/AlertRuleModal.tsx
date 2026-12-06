import React, { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import type { AlertRule, CreateAlertRulePayload } from '../../types/alert';
import type { Application, LogLevel } from '../../types/log';
import { Modal } from '../ui/Modal';

interface AlertRuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateAlertRulePayload) => Promise<void>;
  applications: Application[];
  editingRule?: AlertRule | null;
}

const SEVERITIES: LogLevel[] = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL'];

export const AlertRuleModal: React.FC<AlertRuleModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  applications,
  editingRule = null,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [applicationId, setApplicationId] = useState('');
  const [severity, setSeverity] = useState<LogLevel>('ERROR');
  const [keyword, setKeyword] = useState('');
  const [thresholdCount, setThresholdCount] = useState(5);
  const [windowMinutes, setWindowMinutes] = useState(15);
  const [cooldownMinutes, setCooldownMinutes] = useState(30);
  const [notifyEmail, setNotifyEmail] = useState(false);
  const [notificationEmail, setNotificationEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingRule) {
      setName(editingRule.name);
      setDescription(editingRule.description || '');
      const appIdVal =
        editingRule.applicationId &&
        typeof editingRule.applicationId === 'object'
          ? editingRule.applicationId._id
          : editingRule.applicationId || '';
      setApplicationId(appIdVal);
      setSeverity(editingRule.severity);
      setKeyword(editingRule.keyword || '');
      setThresholdCount(editingRule.thresholdCount);
      setWindowMinutes(editingRule.windowMinutes);
      setCooldownMinutes(editingRule.cooldownMinutes);
      setNotifyEmail(editingRule.notifyEmail);
      setNotificationEmail(editingRule.notificationEmail || '');
    } else {
      setName('');
      setDescription('');
      setApplicationId('');
      setSeverity('ERROR');
      setKeyword('');
      setThresholdCount(5);
      setWindowMinutes(15);
      setCooldownMinutes(30);
      setNotifyEmail(false);
      setNotificationEmail('');
    }
    setError(null);
  }, [isOpen, editingRule]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Rule name must be at least 2 characters.');
      return;
    }

    if (notifyEmail && !notificationEmail.trim()) {
      setError('Please enter a recipient email or disable email notifications.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        applicationId: applicationId || null,
        severity,
        keyword: keyword.trim(),
        thresholdCount,
        windowMinutes,
        cooldownMinutes,
        notifyEmail,
        notificationEmail: notifyEmail ? notificationEmail.trim() : '',
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save alert rule.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingRule ? 'Edit Alert Rule' : 'Create Alert Rule'}
      description="Configure threshold, time-window, and cooldown parameters for automated alerting."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="rule-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Rule Name
            </label>
            <input
              id="rule-name"
              type="text"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Payment Error Spike"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="rule-app"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Target Application
            </label>
            <select
              id="rule-app"
              value={applicationId}
              onChange={(event) => setApplicationId(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            >
              <option value="">All Applications</option>
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name} ({app.environment})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="rule-severity"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Severity Level
            </label>
            <select
              id="rule-severity"
              value={severity}
              onChange={(event) => setSeverity(event.target.value as LogLevel)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            >
              {SEVERITIES.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rule-keyword"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Keyword Filter (Optional)
            </label>
            <input
              id="rule-keyword"
              type="text"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="e.g. timeout or ECONNREFUSED"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="rule-threshold"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Threshold (Logs)
            </label>
            <input
              id="rule-threshold"
              type="number"
              min={1}
              max={10000}
              required
              value={thresholdCount}
              onChange={(event) =>
                setThresholdCount(Math.max(1, Number(event.target.value) || 1))
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="rule-window"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Window (Minutes)
            </label>
            <input
              id="rule-window"
              type="number"
              min={1}
              max={1440}
              required
              value={windowMinutes}
              onChange={(event) =>
                setWindowMinutes(Math.max(1, Number(event.target.value) || 1))
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="rule-cooldown"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Cooldown (Minutes)
            </label>
            <input
              id="rule-cooldown"
              type="number"
              min={1}
              max={1440}
              required
              value={cooldownMinutes}
              onChange={(event) =>
                setCooldownMinutes(Math.max(1, Number(event.target.value) || 1))
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="rule-description"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
          >
            Description
          </label>
          <input
            id="rule-description"
            type="text"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Runbook note or escalation summary..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          />
        </div>

        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#090d16]">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(event) => setNotifyEmail(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Send optional SMTP email when triggered (if configured)</span>
          </label>

          {notifyEmail && (
            <input
              type="email"
              value={notificationEmail}
              onChange={(event) => setNotificationEmail(event.target.value)}
              placeholder="oncall-devops@company.io"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#111726] dark:text-slate-100"
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-500 disabled:opacity-50"
          >
            {submitting
              ? 'Saving...'
              : editingRule
                ? 'Save Rule'
                : 'Create Rule'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
