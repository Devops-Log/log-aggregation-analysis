import { apiClient } from './client';
import type {
  LogDetailResponse,
  LogItem,
  LogQueryParams,
  PaginatedResponse,
  SeedLogsPayload,
  SeedLogsResponse,
} from '../types/log';

export const logsApi = {
  list: (params: LogQueryParams = {}) => {
    const query = new URLSearchParams();

    if (params.search?.trim()) {
      query.set('search', params.search.trim());
    }
    if (params.applicationId && params.applicationId !== 'ALL') {
      query.set('applicationId', params.applicationId);
    }
    if (params.service && params.service !== 'ALL') {
      query.set('service', params.service);
    }
    if (params.level && params.level !== 'ALL') {
      query.set('level', params.level);
    }
    if (params.environment && params.environment !== 'ALL') {
      query.set('environment', params.environment);
    }
    if (params.from) {
      query.set('from', params.from);
    }
    if (params.to) {
      query.set('to', params.to);
    }
    if (params.sortBy) {
      query.set('sortBy', params.sortBy);
    }
    if (params.sortOrder) {
      query.set('sortOrder', params.sortOrder);
    }
    if (params.page) {
      query.set('page', String(params.page));
    }
    if (params.limit) {
      query.set('limit', String(params.limit));
    }

    const qs = query.toString();
    return apiClient.get<PaginatedResponse<LogItem>>(
      `/logs${qs ? `?${qs}` : ''}`
    );
  },

  getById: (id: string) => apiClient.get<LogDetailResponse>(`/logs/${id}`),

  seed: (payload: SeedLogsPayload = {}) =>
    apiClient.post<SeedLogsResponse>('/logs/seed', payload),
};
