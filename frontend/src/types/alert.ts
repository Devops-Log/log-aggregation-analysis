import type { UserRole } from './auth';
import type { LogLevel, PaginationMetadata } from './log';

export type AlertEventStatus = 'open' | 'acknowledged' | 'resolved';

export interface AlertRuleAppRef {
  _id: string;
  name: string;
  environment: string;
}

export interface UserSummaryRef {
  _id: string;
  name: string;
  email: string;
}

export interface AlertRule {
  _id: string;
  name: string;
  description: string;
  applicationId?: string | AlertRuleAppRef | null;
  severity: LogLevel;
  keyword?: string;
  thresholdCount: number;
  windowMinutes: number;
  cooldownMinutes: number;
  notifyEmail: boolean;
  notificationEmail?: string;
  isEnabled: boolean;
  lastTriggeredAt?: string | null;
  createdBy?: string | UserSummaryRef;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateAlertRulePayload {
  name: string;
  description?: string;
  applicationId?: string | null;
  severity: LogLevel;
  keyword?: string;
  thresholdCount: number;
  windowMinutes: number;
  cooldownMinutes: number;
  notifyEmail?: boolean;
  notificationEmail?: string;
  isEnabled?: boolean;
}

export type UpdateAlertRulePayload = Partial<CreateAlertRulePayload>;

export interface AlertEvent {
  _id: string;
  ruleId: string;
  ruleName: string;
  applicationId?: string | null;
  applicationName: string;
  severity: LogLevel;
  matchedCount: number;
  thresholdCount: number;
  windowMinutes: number;
  message: string;
  sampleLogId?: string | null;
  status: AlertEventStatus;
  triggeredAt: string;
  acknowledgedBy?: string | UserSummaryRef | null;
  acknowledgedAt?: string | null;
  resolvedBy?: string | UserSummaryRef | null;
  resolvedAt?: string | null;
  emailDispatched: boolean;
}

export interface AlertEventsListResponse {
  success?: boolean;
  events: AlertEvent[];
  openCount: number;
  pagination: PaginationMetadata;
}

export interface AuditLogItem {
  _id: string;
  actorId: string;
  actorEmail: string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  timestamp: string;
}

export interface AuditLogsListResponse {
  success?: boolean;
  auditLogs: AuditLogItem[];
  pagination: PaginationMetadata;
}

export interface AdminUsersListResponse {
  success?: boolean;
  users: Array<{
    id: string;
    name: string;
    email: string;
    role: UserRole;
    createdAt?: string;
    updatedAt?: string;
  }>;
}

export interface ExportPreviewResponse {
  success?: boolean;
  totalCount: number;
  severityCounts: Record<LogLevel, number>;
}
