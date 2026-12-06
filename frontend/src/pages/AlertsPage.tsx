import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BellRing, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { alertsApi } from '../api/alerts';
import { applicationsApi } from '../api/applications';
import { AlertHistoryList } from '../components/alerts/AlertHistoryList';
import { AlertRuleModal } from '../components/alerts/AlertRuleModal';
import { AlertRulesList } from '../components/alerts/AlertRulesList';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  AlertEvent,
  AlertEventStatus,
  AlertRule,
  CreateAlertRulePayload,
} from '../types/alert';
import type { Application, PaginationMetadata } from '../types/log';

const INITIAL_PAGINATION: PaginationMetadata = {
  page: 1,
  limit: 15,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPrevPage: false,
};

export const AlertsPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab =
    searchParams.get('tab') === 'rules' ? 'rules' : 'history';
  const [activeTab, setActiveTab] = useState<'history' | 'rules'>(initialTab);

  const [applications, setApplications] = useState<Application[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [pagination, setPagination] =
    useState<PaginationMetadata>(INITIAL_PAGINATION);

  const [statusFilter, setStatusFilter] = useState<AlertEventStatus | 'ALL'>(
    'ALL'
  );
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AlertRule | null>(null);
  const [confirmDeleteRule, setConfirmDeleteRule] = useState<AlertRule | null>(
    null
  );

  useEffect(() => {
    applicationsApi
      .list()
      .then((res) => setApplications(res.applications))
      .catch(() => undefined);
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rulesRes, eventsRes] = await Promise.all([
        alertsApi.listRules(),
        alertsApi.listEvents({
          status: statusFilter,
          page,
          limit: 15,
        }),
      ]);

      setRules(rulesRes.rules);
      setEvents(eventsRes.events);
      setOpenCount(eventsRes.openCount);
      setPagination(eventsRes.pagination);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to load alerting data.'
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const switchTab = (tab: 'history' | 'rules') => {
    setActiveTab(tab);
    setSearchParams(tab === 'rules' ? { tab: 'rules' } : {}, { replace: true });
  };

  const notifyBellChanged = () => {
    window.dispatchEvent(new CustomEvent('centrallog:alerts-updated'));
  };

  const handleCreateOrUpdateRule = async (payload: CreateAlertRulePayload) => {
    if (editingRule) {
      const res = await alertsApi.updateRule(editingRule._id, payload);
      setRules((prev) =>
        prev.map((item) => (item._id === editingRule._id ? res.rule : item))
      );
      toast.success(`Updated rule "${res.rule.name}".`);
      return;
    }

    const res = await alertsApi.createRule(payload);
    setRules((prev) => [res.rule, ...prev]);
    toast.success(`Created alert rule "${res.rule.name}".`);
  };

  const handleToggleRule = async (rule: AlertRule) => {
    setBusyId(rule._id);
    try {
      const res = await alertsApi.toggleRule(rule._id);
      setRules((prev) =>
        prev.map((item) => (item._id === rule._id ? res.rule : item))
      );
      toast.info(
        `Rule "${rule.name}" ${res.rule.isEnabled ? 'enabled' : 'disabled'}.`
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to toggle rule.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRule = async () => {
    if (!confirmDeleteRule) return;
    const target = confirmDeleteRule;
    setBusyId(target._id);
    try {
      await alertsApi.deleteRule(target._id);
      setRules((prev) => prev.filter((item) => item._id !== target._id));
      setConfirmDeleteRule(null);
      toast.success(`Deleted rule "${target.name}".`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to delete rule.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAcknowledge = async (eventId: string) => {
    setBusyId(eventId);
    try {
      const res = await alertsApi.acknowledgeEvent(eventId);
      setEvents((prev) =>
        prev.map((item) => (item._id === eventId ? res.event : item))
      );
      setOpenCount((prev) => Math.max(0, prev - 1));
      notifyBellChanged();
      toast.success('Alert incident acknowledged.');
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to acknowledge alert.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (eventId: string) => {
    setBusyId(eventId);
    try {
      const target = events.find((item) => item._id === eventId);
      const res = await alertsApi.resolveEvent(eventId);
      setEvents((prev) =>
        prev.map((item) => (item._id === eventId ? res.event : item))
      );
      if (target?.status === 'open') {
        setOpenCount((prev) => Math.max(0, prev - 1));
      }
      notifyBellChanged();
      toast.success('Alert incident resolved.');
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to resolve alert.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 p-4 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Alert Rules &amp; Incidents
            </h1>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${
                openCount > 0
                  ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {openCount} Open
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure threshold rules, inspect triggered incidents, and manage acknowledgements
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchAll()}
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
                setEditingRule(null);
                setRuleModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              <span>Create Rule</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs + Status Filter */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
          <button
            type="button"
            onClick={() => switchTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Alert History ({pagination.total})</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('rules')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'rules'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <BellRing className="h-3.5 w-3.5" />
            <span>Alert Rules ({rules.length})</span>
          </button>
        </div>

        {activeTab === 'history' && (
          <select
            aria-label="Filter alert events by status"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as AlertEventStatus | 'ALL');
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 shadow-sm outline-none focus:border-blue-500 dark:border-slate-800 dark:bg-[#111726] dark:text-slate-200"
          >
            <option value="ALL">All Statuses</option>
            <option value="open">open</option>
            <option value="acknowledged">acknowledged</option>
            <option value="resolved">resolved</option>
          </select>
        )}
      </div>

      {error ? (
        <ErrorState
          title="Could not load alerting workspace"
          message={error}
          onRetry={() => void fetchAll()}
        />
      ) : activeTab === 'history' ? (
        <AlertHistoryList
          events={events}
          pagination={pagination}
          loading={loading}
          busyId={busyId}
          onAcknowledge={(id) => void handleAcknowledge(id)}
          onResolve={(id) => void handleResolve(id)}
          onPageChange={(nextPage) => setPage(nextPage)}
        />
      ) : (
        <AlertRulesList
          rules={rules}
          loading={loading}
          isAdmin={isAdmin}
          busyId={busyId}
          onCreateClick={() => {
            setEditingRule(null);
            setRuleModalOpen(true);
          }}
          onEditClick={(rule) => {
            setEditingRule(rule);
            setRuleModalOpen(true);
          }}
          onToggleRule={(rule) => void handleToggleRule(rule)}
          onDeleteRule={(rule) => setConfirmDeleteRule(rule)}
        />
      )}

      <AlertRuleModal
        isOpen={ruleModalOpen}
        onClose={() => {
          setRuleModalOpen(false);
          setEditingRule(null);
        }}
        onSubmit={handleCreateOrUpdateRule}
        applications={applications}
        editingRule={editingRule}
      />

      <Modal
        isOpen={Boolean(confirmDeleteRule)}
        onClose={() => setConfirmDeleteRule(null)}
        title="Delete Alert Rule?"
        description={confirmDeleteRule?.name}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDeleteRule(null)}
              className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteRule()}
              disabled={Boolean(busyId)}
              className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              Delete Rule
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          This stops future evaluations for this rule. Existing alert history
          events remain preserved for auditability.
        </p>
      </Modal>
    </div>
  );
};
