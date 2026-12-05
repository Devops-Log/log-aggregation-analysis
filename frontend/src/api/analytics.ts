import { apiClient } from './client';
import type {
  AnalyticsApplicationsResponse,
  AnalyticsQueryParams,
  AnalyticsSummaryResponse,
  AnalyticsTimeseriesResponse,
  RecentActivityResponse,
} from '../types/analytics';

function buildAnalyticsQuery(
  params: AnalyticsQueryParams & { limit?: number }
): string {
  const query = new URLSearchParams();
  if (params.range) {
    query.set('range', params.range);
  }
  if (params.applicationId && params.applicationId !== 'ALL') {
    query.set('applicationId', params.applicationId);
  }
  if (params.limit) {
    query.set('limit', String(params.limit));
  }
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const analyticsApi = {
  getSummary: (params: AnalyticsQueryParams = {}) =>
    apiClient.get<AnalyticsSummaryResponse>(
      `/analytics/summary${buildAnalyticsQuery(params)}`
    ),

  getTimeseries: (params: AnalyticsQueryParams = {}) =>
    apiClient.get<AnalyticsTimeseriesResponse>(
      `/analytics/timeseries${buildAnalyticsQuery(params)}`
    ),

  getApplications: (params: AnalyticsQueryParams = {}) =>
    apiClient.get<AnalyticsApplicationsResponse>(
      `/analytics/applications${buildAnalyticsQuery(params)}`
    ),

  getRecentActivity: (params: AnalyticsQueryParams & { limit?: number } = {}) =>
    apiClient.get<RecentActivityResponse>(
      `/analytics/recent-activity${buildAnalyticsQuery(params)}`
    ),
};
