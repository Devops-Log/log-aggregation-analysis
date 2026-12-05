export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';

export type ApplicationEnvironment =
  | 'production'
  | 'staging'
  | 'development'
  | 'testing';

export interface ApplicationOwner {
  id: string;
  name: string;
  email: string;
}

export interface Application {
  id: string;
  name: string;
  environment: ApplicationEnvironment;
  description: string;
  owner: ApplicationOwner | string;
  apiKeyPrefix: string;
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateApplicationPayload {
  name: string;
  environment: ApplicationEnvironment;
  description?: string;
}

export interface UpdateApplicationPayload {
  name?: string;
  environment?: ApplicationEnvironment;
  description?: string;
  isActive?: boolean;
}

export interface ApplicationsListResponse {
  success?: boolean;
  applications: Application[];
}

export interface ApplicationMutationResponse {
  success?: boolean;
  message?: string;
  application: Application;
  apiKey?: string;
}

export interface LogApplicationRef {
  _id: string;
  name: string;
  environment: string;
  apiKeyPrefix: string;
}

export interface LogItem {
  _id: string;
  applicationId?: string | LogApplicationRef | null;
  service: string;
  environment: string;
  level: LogLevel;
  message: string;
  traceId?: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface PaginationMetadata {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T> {
  success?: boolean;
  logs: T[];
  pagination: PaginationMetadata;
}

export interface LogQueryParams {
  search?: string;
  applicationId?: string;
  service?: string;
  level?: string;
  environment?: string;
  from?: string;
  to?: string;
  sortBy?: 'timestamp' | 'level' | 'service' | 'environment';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface LogDetailResponse {
  success?: boolean;
  log: LogItem;
}

export interface SeedLogsPayload {
  applicationId?: string;
  count?: number;
}

export interface SeedLogsResponse {
  success?: boolean;
  message: string;
  count: number;
  applicationId: string | null;
}
