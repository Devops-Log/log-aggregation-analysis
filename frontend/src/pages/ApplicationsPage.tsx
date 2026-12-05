import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Edit3,
  ExternalLink,
  KeyRound,
  Plus,
  Power,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { applicationsApi } from '../api/applications';
import { ApiKeyModal } from '../components/applications/ApiKeyModal';
import { CreateAppModal } from '../components/applications/CreateAppModal';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { SkeletonCard } from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  Application,
  ApplicationEnvironment,
  CreateApplicationPayload,
} from '../types/log';

const ENV_BADGE_CLASSES: Record<ApplicationEnvironment, string> = {
  production:
    'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400',
  staging:
    'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  development:
    'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400',
  testing:
    'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400',
};

export const ApplicationsPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [envFilter, setEnvFilter] = useState<ApplicationEnvironment | 'ALL'>(
    'ALL'
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<Application | null>(null);

  const [revealedApp, setRevealedApp] = useState<Application | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [isKeyRotation, setIsKeyRotation] = useState(false);

  const [confirmRotateApp, setConfirmRotateApp] = useState<Application | null>(
    null
  );
  const [confirmDeleteApp, setConfirmDeleteApp] = useState<Application | null>(
    null
  );
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await applicationsApi.list({
        environment: envFilter,
        search,
      });
      setApplications(response.applications);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load registered applications.'
      );
    } finally {
      setLoading(false);
    }
  }, [envFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchApplications();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchApplications]);

  const handleCreateOrUpdate = async (payload: CreateApplicationPayload) => {
    if (editingApp) {
      const res = await applicationsApi.update(editingApp.id, payload);
      setApplications((prev) =>
        prev.map((app) => (app.id === editingApp.id ? res.application : app))
      );
      toast.success(`Updated ${res.application.name}.`);
      return;
    }

    const res = await applicationsApi.create(payload);
    setApplications((prev) => [res.application, ...prev]);
    toast.success(`Registered ${res.application.name}.`);
    if (res.apiKey) {
      setRevealedApp(res.application);
      setRevealedKey(res.apiKey);
      setIsKeyRotation(false);
    }
  };

  const handleToggleActive = async (app: Application) => {
    setActionBusyId(app.id);
    try {
      const res = await applicationsApi.update(app.id, {
        isActive: !app.isActive,
      });
      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? res.application : item))
      );
      toast.info(
        `${app.name} ingestion key ${res.application.isActive ? 'enabled' : 'disabled'}.`
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to update application.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmRotate = async () => {
    if (!confirmRotateApp) return;
    const target = confirmRotateApp;
    setActionBusyId(target.id);
    try {
      const res = await applicationsApi.rotateKey(target.id);
      setApplications((prev) =>
        prev.map((item) => (item.id === target.id ? res.application : item))
      );
      setConfirmRotateApp(null);
      if (res.apiKey) {
        setRevealedApp(res.application);
        setRevealedKey(res.apiKey);
        setIsKeyRotation(true);
      }
      toast.success(`API key rotated for ${target.name}.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to rotate API key.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteApp) return;
    const target = confirmDeleteApp;
    setActionBusyId(target.id);
    try {
      await applicationsApi.remove(target.id);
      setApplications((prev) => prev.filter((item) => item.id !== target.id));
      setConfirmDeleteApp(null);
      toast.success(`Removed ${target.name}.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to delete application.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <div className="space-y-6 p-4 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Registered Applications
            </h1>
            {!isAdmin && (
              <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                Read-only
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage microservice sources, ingestion API keys, and environment tags
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchApplications()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-[#111726] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingApp(null);
                setFormModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              <span>Register Application</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111726] sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search applications by name or description..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pr-4 pl-9 text-xs text-slate-900 outline-none transition focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
          />
        </div>

        <select
          aria-label="Filter by environment"
          value={envFilter}
          onChange={(event) =>
            setEnvFilter(event.target.value as ApplicationEnvironment | 'ALL')
          }
          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
        >
          <option value="ALL">All Environments</option>
          <option value="production">production</option>
          <option value="staging">staging</option>
          <option value="development">development</option>
          <option value="testing">testing</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load applications"
          message={error}
          onRetry={() => void fetchApplications()}
        />
      ) : applications.length === 0 ? (
        <EmptyState
          title="No applications registered"
          description={
            isAdmin
              ? 'Register your first microservice or worker to generate a scoped X-API-Key for log ingestion.'
              : 'No applications match your current filter criteria.'
          }
          icon={<Server className="h-6 w-6 text-blue-500" />}
          action={
            isAdmin
              ? {
                  label: 'Register Application',
                  onClick: () => {
                    setEditingApp(null);
                    setFormModalOpen(true);
                  },
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {applications.map((app) => {
            const busy = actionBusyId === app.id;

            return (
              <article
                key={app.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 dark:border-slate-800 dark:bg-[#111726] dark:hover:border-slate-700"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-mono text-base font-bold text-slate-900 dark:text-white">
                        {app.name}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${ENV_BADGE_CLASSES[app.environment]}`}
                        >
                          {app.environment}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${
                            app.isActive
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              app.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {app.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/logs?applicationId=${app.id}`)}
                      title="Open logs for this application"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-blue-50 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-400"
                    >
                      <span>Logs</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>

                  <p className="mt-3 line-clamp-2 min-h-[2.25rem] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {app.description || 'No service description provided.'}
                  </p>

                  <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] dark:border-slate-800 dark:bg-[#090d16]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        Key Prefix
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {app.apiKeyPrefix}••••••••
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        Last Ingest
                      </span>
                      <span className="text-slate-700 dark:text-slate-300">
                        {app.lastUsedAt
                          ? new Date(app.lastUsedAt).toLocaleString()
                          : 'Never'}
                      </span>
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3.5 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditingApp(app);
                          setFormModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleActive(app)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Power className="h-3 w-3" />
                        <span>{app.isActive ? 'Disable' : 'Enable'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmRotateApp(app)}
                        title="Rotate API Key"
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-950/50"
                      >
                        <KeyRound className="h-3 w-3" />
                        <span>Rotate</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteApp(app)}
                        aria-label={`Delete ${app.name}`}
                        className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <CreateAppModal
        isOpen={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingApp(null);
        }}
        onSubmit={handleCreateOrUpdate}
        editingApp={editingApp}
      />

      {/* One-time Key Reveal Modal */}
      <ApiKeyModal
        isOpen={Boolean(revealedApp && revealedKey)}
        onClose={() => {
          setRevealedApp(null);
          setRevealedKey(null);
        }}
        application={revealedApp}
        apiKey={revealedKey}
        isRotation={isKeyRotation}
      />

      {/* Confirm Key Rotation Modal */}
      <Modal
        isOpen={Boolean(confirmRotateApp)}
        onClose={() => setConfirmRotateApp(null)}
        title="Rotate Ingestion API Key?"
        description={
          confirmRotateApp
            ? `Application: ${confirmRotateApp.name} (${confirmRotateApp.environment})`
            : undefined
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmRotateApp(null)}
              className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmRotate()}
              disabled={Boolean(actionBusyId)}
              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
            >
              Rotate Key
            </button>
          </>
        }
      >
        <div className="flex items-start gap-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <p>
            Rotating the key immediately invalidates the current prefix{' '}
            <code className="font-mono font-semibold">
              {confirmRotateApp?.apiKeyPrefix}••••••••
            </code>
            . Any services using the old key will receive 401 errors until
            updated.
          </p>
        </div>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={Boolean(confirmDeleteApp)}
        onClose={() => setConfirmDeleteApp(null)}
        title="Delete Application?"
        description={
          confirmDeleteApp
            ? `Application: ${confirmDeleteApp.name} (${confirmDeleteApp.environment})`
            : undefined
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDeleteApp(null)}
              className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={Boolean(actionBusyId)}
              className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              Delete Application
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          This revokes the application&apos;s ingestion key and removes its
          registration. Historical log records remain searchable in Log Explorer.
        </p>
      </Modal>
    </div>
  );
};
