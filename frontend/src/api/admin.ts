import { apiClient } from './client';
import type {
  AdminUsersListResponse,
  AuditLogsListResponse,
} from '../types/alert';
import type { User, UserRole } from '../types/auth';

export const adminApi = {
  listUsers: (params: { search?: string; role?: UserRole | 'ALL' } = {}) => {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.role && params.role !== 'ALL') query.set('role', params.role);
    const qs = query.toString();
    return apiClient.get<AdminUsersListResponse>(
      `/admin/users${qs ? `?${qs}` : ''}`
    );
  },

  updateUserRole: (id: string, role: UserRole) =>
    apiClient.patch<{ success?: boolean; message?: string; user: User }>(
      `/admin/users/${id}/role`,
      { role }
    ),

  deleteUser: (id: string) =>
    apiClient.delete<{ success?: boolean; message: string }>(
      `/admin/users/${id}`
    ),

  listAuditLogs: (
    params: {
      action?: string;
      resourceType?: string;
      page?: number;
      limit?: number;
    } = {}
  ) => {
    const query = new URLSearchParams();
    if (params.action && params.action !== 'ALL') {
      query.set('action', params.action);
    }
    if (params.resourceType && params.resourceType !== 'ALL') {
      query.set('resourceType', params.resourceType);
    }
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiClient.get<AuditLogsListResponse>(
      `/admin/audit-logs${qs ? `?${qs}` : ''}`
    );
  },
};
