import React, { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import type {
  Application,
  ApplicationEnvironment,
  CreateApplicationPayload,
} from '../../types/log';

interface CreateAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateApplicationPayload) => Promise<void>;
  editingApp?: Application | null;
}

const ENVIRONMENTS: ApplicationEnvironment[] = [
  'production',
  'staging',
  'development',
  'testing',
];

export const CreateAppModal: React.FC<CreateAppModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  editingApp = null,
}) => {
  const [name, setName] = useState('');
  const [environment, setEnvironment] =
    useState<ApplicationEnvironment>('production');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingApp) {
      setName(editingApp.name);
      setEnvironment(editingApp.environment);
      setDescription(editingApp.description || '');
    } else {
      setName('');
      setEnvironment('production');
      setDescription('');
    }
    setError(null);
  }, [isOpen, editingApp]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Application name must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        environment,
        description: description.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save application.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingApp ? 'Edit Application' : 'Register New Application'}
      description={
        editingApp
          ? 'Update service metadata and target environment.'
          : 'Provision a new ingestion key for your microservice or worker.'
      }
      size="md"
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

        <div>
          <label
            htmlFor="app-name"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
          >
            Application Name
          </label>
          <input
            id="app-name"
            type="text"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. payment-api"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="app-env"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
          >
            Environment
          </label>
          <select
            id="app-env"
            value={environment}
            onChange={(event) =>
              setEnvironment(event.target.value as ApplicationEnvironment)
            }
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          >
            {ENVIRONMENTS.map((envOption) => (
              <option key={envOption} value={envOption}>
                {envOption}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="app-description"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
          >
            Description
          </label>
          <textarea
            id="app-description"
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Brief description of what this service handles..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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
              : editingApp
                ? 'Save Changes'
                : 'Register & Generate Key'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
