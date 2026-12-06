import { apiClient } from './client';
import type {
  AlertEvent,
  AlertEventsListResponse,
  AlertEventStatus,
  AlertRule,
  CreateAlertRulePayload,
  UpdateAlertRulePayload,
} from '../types/alert';

export interface ListAlertEventsParams {
  status?: AlertEventStatus | 'ALL';
  severity?: string;
  applicationId?: string;
  page?: number;
  limit?: number;
}

export const alertsApi = {
  listRules: () =>
    apiClient.get<{ success?: boolean; rules: AlertRule[] }>('/alerts/rules'),

  createRule: (payload: CreateAlertRulePayload) =>
    apiClient.post<{ success?: boolean; rule: AlertRule }>(
      '/alerts/rules',
      payload
    ),

  updateRule: (id: string, payload: UpdateAlertRulePayload) =>
    apiClient.patch<{ success?: boolean; rule: AlertRule }>(
      `/alerts/rules/${id}`,
      payload
    ),

  toggleRule: (id: string) =>
    apiClient.patch<{ success?: boolean; rule: AlertRule }>(
      `/alerts/rules/${id}/toggle`
    ),

  deleteRule: (id: string) =>
    apiClient.delete<{ success?: boolean; message: string }>(
      `/alerts/rules/${id}`
    ),

  listEvents: (params: ListAlertEventsParams = {}) => {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'ALL') {
      query.set('status', params.status);
    }
    if (params.severity && params.severity !== 'ALL') {
      query.set('severity', params.severity);
    }
    if (params.applicationId && params.applicationId !== 'ALL') {
      query.set('applicationId', params.applicationId);
    }
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const qs = query.toString();
    return apiClient.get<AlertEventsListResponse>(
      `/alerts/events${qs ? `?${qs}` : ''}`
    );
  },

  acknowledgeEvent: (id: string) =>
    apiClient.patch<{ success?: boolean; event: AlertEvent }>(
      `/alerts/events/${id}/acknowledge`
    ),

  resolveEvent: (id: string) =>
    apiClient.patch<{ success?: boolean; event: AlertEvent }>(
      `/alerts/events/${id}/resolve`
    ),
};
