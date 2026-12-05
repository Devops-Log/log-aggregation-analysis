import { apiClient } from './client';
import type {
  Application,
  ApplicationEnvironment,
  ApplicationMutationResponse,
  ApplicationsListResponse,
  CreateApplicationPayload,
  UpdateApplicationPayload,
} from '../types/log';

export interface ListApplicationsParams {
  environment?: ApplicationEnvironment | 'ALL';
  isActive?: boolean;
  search?: string;
}

export const applicationsApi = {
  list: (params: ListApplicationsParams = {}) => {
    const query = new URLSearchParams();
    if (params.environment && params.environment !== 'ALL') {
      query.set('environment', params.environment);
    }
    if (params.isActive !== undefined) {
      query.set('isActive', String(params.isActive));
    }
    if (params.search?.trim()) {
      query.set('search', params.search.trim());
    }
    const qs = query.toString();
    return apiClient.get<ApplicationsListResponse>(
      `/applications${qs ? `?${qs}` : ''}`
    );
  },

  getById: (id: string) =>
    apiClient.get<{ success?: boolean; application: Application }>(
      `/applications/${id}`
    ),

  create: (payload: CreateApplicationPayload) =>
    apiClient.post<ApplicationMutationResponse>('/applications', payload),

  update: (id: string, payload: UpdateApplicationPayload) =>
    apiClient.patch<ApplicationMutationResponse>(
      `/applications/${id}`,
      payload
    ),

  rotateKey: (id: string) =>
    apiClient.post<ApplicationMutationResponse>(
      `/applications/${id}/rotate-key`
    ),

  remove: (id: string) =>
    apiClient.delete<{ success?: boolean; message: string }>(
      `/applications/${id}`
    ),
};
