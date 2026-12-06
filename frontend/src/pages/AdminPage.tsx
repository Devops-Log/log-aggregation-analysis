import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react';
import { adminApi } from '../api/admin';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { SkeletonTable } from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AuditLogItem } from '../types/alert';
import type { UserRole } from '../types/auth';
import type { PaginationMetadata } from '../types/log';

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

const INITIAL_AUDIT_PAGINATION: PaginationMetadata = {
  page: 1,
  limit: 15,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPrevPage: false,
};

export const AdminPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'users' | 'audit'>('users');

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'ALL'>('ALL');
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPagination, setAuditPagination] = useState<PaginationMetadata>(
    INITIAL_AUDIT_PAGINATION
  );
  const [auditPage, setAuditPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: ManagedUser;
    nextRole: UserRole;
  } | null>(null);
  const [pendingDeleteUser, setPendingDeleteUser] =
    useState<ManagedUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const res = await adminApi.listUsers({
        search: userSearch,
        role: roleFilter,
      });
      setUsers(res.users);
    } catch (err: unknown) {
      setUsersError(
        err instanceof Error ? err.message : 'Unable to load workspace users.'
      );
    } finally {
      setLoadingUsers(false);
    }
  }, [userSearch, roleFilter]);

  const fetchAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    setAuditError(null);
    try {
      const res = await adminApi.listAuditLogs({
        action: actionFilter,
        page: auditPage,
        limit: 15,
      });
      setAuditLogs(res.auditLogs);
      setAuditPagination(res.pagination);
    } catch (err: unknown) {
      setAuditError(
        err instanceof Error ? err.message : 'Unable to load audit logs.'
      );
    } finally {
      setLoadingAudit(false);
    }
  }, [actionFilter, auditPage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  useEffect(() => {
    void fetchAuditLogs();
  }, [fetchAuditLogs]);

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    const { user, nextRole } = pendingRoleChange;
    setBusyId(user.id);
    try {
      const res = await adminApi.updateUserRole(user.id, nextRole);
      setUsers((prev) =>
        prev.map((item) =>
          item.id === user.id ? { ...item, role: res.user.role } : item
        )
      );
      setPendingRoleChange(null);
      toast.success(`Updated ${user.email} to ${nextRole}.`);
      void fetchAuditLogs();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to update user role.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!pendingDeleteUser) return;
    const target = pendingDeleteUser;
    setBusyId(target.id);
    try {
      await adminApi.deleteUser(target.id);
      setUsers((prev) => prev.filter((item) => item.id !== target.id));
      setPendingDeleteUser(null);
      toast.success(`Deleted user ${target.email}.`);
      void fetchAuditLogs();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to delete user.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 p-4 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Admin Console
            </h1>
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              <Shield className="h-3 w-3" />
              <span>Admin Only</span>
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage workspace user permissions and inspect administrative audit logs
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void fetchUsers();
            void fetchAuditLogs();
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111726] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'users'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Users &amp; Roles ({users.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'audit'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Audit Logs ({auditPagination.total})</span>
        </button>
      </div>

      {activeTab === 'users' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111726] sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Search users by name or email..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pr-4 pl-9 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
              />
            </div>

            <select
              aria-label="Filter users by role"
              value={roleFilter}
              onChange={(event) =>
                setRoleFilter(event.target.value as UserRole | 'ALL')
              }
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            >
              <option value="ALL">All Roles</option>
              <option value="admin">admin</option>
              <option value="viewer">viewer</option>
            </select>
          </div>

          {loadingUsers ? (
            <SkeletonTable rows={5} columns={4} />
          ) : usersError ? (
            <ErrorState
              title="Unable to load users"
              message={usersError}
              onRetry={() => void fetchUsers()}
            />
          ) : users.length === 0 ? (
            <EmptyState
              title="No matching users"
              description="Adjust your search or role filter."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111726]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="border-b border-slate-200 bg-slate-100 font-mono text-[10px] uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-[#0d1322] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Joined</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                    {users.map((u) => {
                      const isSelf = currentUser?.id === u.id;
                      const busy = busyId === u.id;
                      const nextRole: UserRole =
                        u.role === 'admin' ? 'viewer' : 'admin';

                      return (
                        <tr
                          key={u.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {u.name}
                              </span>
                              {isSelf && (
                                <span className="rounded bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] text-blue-600 dark:text-blue-400">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-slate-500">
                              {u.email}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                                u.role === 'admin'
                                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                                  : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3.5 font-mono text-slate-500 dark:text-slate-400">
                            {u.createdAt
                              ? new Date(u.createdAt).toLocaleDateString()
                              : '—'}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isSelf || busy}
                                onClick={() =>
                                  setPendingRoleChange({ user: u, nextRole })
                                }
                                title={
                                  isSelf
                                    ? 'Cannot modify your own role'
                                    : `Change role to ${nextRole}`
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <UserCog className="h-3.5 w-3.5" />
                                <span>
                                  {u.role === 'admin'
                                    ? 'Make Viewer'
                                    : 'Make Admin'}
                                </span>
                              </button>

                              <button
                                type="button"
                                disabled={isSelf || busy}
                                onClick={() => setPendingDeleteUser(u)}
                                aria-label={`Delete user ${u.email}`}
                                className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111726]">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Filter by Action
            </span>
            <select
              aria-label="Filter audit logs by action"
              value={actionFilter}
              onChange={(event) => {
                setActionFilter(event.target.value);
                setAuditPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#090d16] dark:text-slate-100"
            >
              <option value="ALL">All Actions</option>
              <option value="USER_ROLE_UPDATED">USER_ROLE_UPDATED</option>
              <option value="USER_DELETED">USER_DELETED</option>
            </select>
          </div>

          {loadingAudit ? (
            <SkeletonTable rows={6} columns={4} />
          ) : auditError ? (
            <ErrorState
              title="Unable to load audit logs"
              message={auditError}
              onRetry={() => void fetchAuditLogs()}
            />
          ) : auditLogs.length === 0 ? (
            <EmptyState
              title="No audit events yet"
              description="Sensitive administrative actions such as role changes and user deletions will appear here."
              icon={<History className="h-6 w-6 text-blue-500" />}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111726]">
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs text-slate-700 dark:text-slate-300">
                  <thead className="border-b border-slate-200 bg-slate-100 text-[10px] uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-[#0d1322] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                    {auditLogs.map((entry) => (
                      <tr
                        key={entry._id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500 dark:text-slate-400">
                          {new Date(entry.timestamp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {entry.actorName}
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {entry.actorEmail}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                            {entry.action}
                          </span>
                        </td>
                        <td className="max-w-md truncate px-4 py-3 text-[11px] text-slate-600 dark:text-slate-400">
                          {JSON.stringify(entry.details ?? {})}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <footer className="flex items-center justify-between border-t border-slate-200 px-4 py-3 font-mono text-xs text-slate-500 dark:border-slate-800">
                <span>
                  Page {auditPagination.page} of {auditPagination.totalPages} (
                  {auditPagination.total} total)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!auditPagination.hasPrevPage}
                    onClick={() => setAuditPage((p) => p - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={!auditPagination.hasNextPage}
                    onClick={() => setAuditPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </footer>
            </div>
          )}
        </div>
      )}

      {/* Role Update Confirmation Modal */}
      <Modal
        isOpen={Boolean(pendingRoleChange)}
        onClose={() => setPendingRoleChange(null)}
        title="Confirm Role Change"
        description={pendingRoleChange?.user.email}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingRoleChange(null)}
              className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmRoleChange()}
              disabled={Boolean(busyId)}
              className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              Confirm Role Update
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Change <strong>{pendingRoleChange?.user.name}</strong>&apos;s role
          from{' '}
          <code className="font-mono font-semibold">
            {pendingRoleChange?.user.role}
          </code>{' '}
          to{' '}
          <code className="font-mono font-semibold">
            {pendingRoleChange?.nextRole}
          </code>
          ? This action is recorded in the audit log.
        </p>
      </Modal>

      {/* Delete User Confirmation Modal */}
      <Modal
        isOpen={Boolean(pendingDeleteUser)}
        onClose={() => setPendingDeleteUser(null)}
        title="Delete User Account?"
        description={pendingDeleteUser?.email}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingDeleteUser(null)}
              className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteUser()}
              disabled={Boolean(busyId)}
              className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              Delete User
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Permanently remove <strong>{pendingDeleteUser?.name}</strong> (
          {pendingDeleteUser?.email})? This action is recorded in the audit log.
        </p>
      </Modal>
    </div>
  );
};
