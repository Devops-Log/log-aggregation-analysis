import {
  apiClient,
  ApiClientError,
  API_URL,
  clearStoredSession,
  TOKEN_STORAGE_KEY,
} from './client';
import type { ExportPreviewResponse } from '../types/alert';

export type ExportFormat = 'csv' | 'json';

export interface ReportFilterParams {
  applicationId?: string;
  level?: string;
  environment?: string;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
}

function buildReportQuery(
  params: ReportFilterParams & { format?: ExportFormat }
): string {
  const query = new URLSearchParams();
  if (params.format) query.set('format', params.format);
  if (params.applicationId && params.applicationId !== 'ALL') {
    query.set('applicationId', params.applicationId);
  }
  if (params.level && params.level !== 'ALL') {
    query.set('level', params.level);
  }
  if (params.environment && params.environment !== 'ALL') {
    query.set('environment', params.environment);
  }
  if (params.search?.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

function extractFilename(
  contentDisposition: string | null,
  fallback: string
): string {
  if (!contentDisposition) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(contentDisposition);
  return match?.[1] || fallback;
}

export const reportsApi = {
  preview: (params: ReportFilterParams = {}) =>
    apiClient.get<ExportPreviewResponse>(
      `/reports/preview${buildReportQuery(params)}`
    ),

  downloadExport: async (
    format: ExportFormat,
    params: ReportFilterParams = {}
  ): Promise<{ filename: string }> => {
    const base = API_URL.replace(/\/+$/, '');
    const qs = buildReportQuery({ ...params, format });
    const url = `${base}/reports/export${qs}`;

    const headers = new Headers();
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(url, { method: 'GET', headers });

    if (response.status === 401) {
      clearStoredSession();
      throw new ApiClientError('Session expired. Please sign in again.', 401);
    }

    if (!response.ok) {
      let message = `Export failed with status ${response.status}`;
      try {
        const errPayload = (await response.json()) as { message?: string };
        if (errPayload.message) message = errPayload.message;
      } catch {
        // Ignore non-JSON error body
      }
      throw new ApiClientError(message, response.status);
    }

    const blob = await response.blob();
    const fallbackName = `centrallog-export-${new Date()
      .toISOString()
      .slice(0, 10)}.${format}`;
    const filename = extractFilename(
      response.headers.get('content-disposition'),
      fallbackName
    );

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);

    return { filename };
  },
};
