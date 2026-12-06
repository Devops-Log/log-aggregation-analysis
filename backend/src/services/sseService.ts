import crypto from 'crypto';
import { Response } from 'express';

export interface SseClientFilters {
  applicationId?: string;
  level?: string;
}

interface SseClient {
  id: string;
  res: Response;
  filters: SseClientFilters;
}

export interface StreamLogPayload {
  _id: string;
  applicationId?: unknown;
  service: string;
  environment: string;
  level: string;
  message: string;
  traceId?: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

const HEARTBEAT_INTERVAL_MS = 25_000;

class SseBroadcasterService {
  private readonly clients = new Map<string, SseClient>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  public addClient(res: Response, filters: SseClientFilters = {}): string {
    const id = crypto.randomUUID();
    this.clients.set(id, { id, res, filters });

    this.writeEvent(res, 'connected', {
      clientId: id,
      timestamp: new Date().toISOString(),
    });

    this.ensureHeartbeat();
    return id;
  }

  public removeClient(id: string): void {
    this.clients.delete(id);
    if (this.clients.size === 0 && this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public broadcastLog(rawLog: unknown): void {
    if (this.clients.size === 0) return;

    const payload = this.normalizeLogPayload(rawLog);
    if (!payload) return;

    for (const [clientId, client] of this.clients.entries()) {
      if (!this.matchesFilters(payload, client.filters)) {
        continue;
      }

      const ok = this.writeEvent(client.res, 'log', payload);
      if (!ok) {
        this.removeClient(clientId);
      }
    }
  }

  public broadcastLogs(rawLogs: unknown[]): void {
    if (this.clients.size === 0) return;
    for (const item of rawLogs) {
      this.broadcastLog(item);
    }
  }

  public broadcastAlert(rawAlert: unknown): void {
    if (this.clients.size === 0 || !rawAlert || typeof rawAlert !== 'object') {
      return;
    }

    const record =
      'toObject' in rawAlert &&
      typeof (rawAlert as { toObject?: () => Record<string, unknown> })
        .toObject === 'function'
        ? (rawAlert as { toObject: () => Record<string, unknown> }).toObject()
        : (rawAlert as Record<string, unknown>);

    const payload = {
      _id: String(record._id ?? ''),
      ruleId: String(record.ruleId ?? ''),
      ruleName: String(record.ruleName ?? ''),
      applicationId: record.applicationId ? String(record.applicationId) : null,
      applicationName: String(record.applicationName ?? 'All Applications'),
      severity: String(record.severity ?? 'ERROR'),
      matchedCount: Number(record.matchedCount ?? 0),
      thresholdCount: Number(record.thresholdCount ?? 0),
      windowMinutes: Number(record.windowMinutes ?? 15),
      message: String(record.message ?? ''),
      status: String(record.status ?? 'open'),
      triggeredAt: record.triggeredAt
        ? new Date(record.triggeredAt as string | Date).toISOString()
        : new Date().toISOString(),
    };

    for (const [clientId, client] of this.clients.entries()) {
      if (
        client.filters.applicationId &&
        client.filters.applicationId !== 'ALL' &&
        payload.applicationId &&
        payload.applicationId !== client.filters.applicationId
      ) {
        continue;
      }

      const ok = this.writeEvent(client.res, 'alert', payload);
      if (!ok) {
        this.removeClient(clientId);
      }
    }
  }

  private ensureHeartbeat(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      const now = new Date().toISOString();
      for (const [clientId, client] of this.clients.entries()) {
        const ok = this.writeEvent(client.res, 'heartbeat', { timestamp: now });
        if (!ok) {
          this.removeClient(clientId);
        }
      }
    }, HEARTBEAT_INTERVAL_MS);

    if (typeof this.heartbeatTimer.unref === 'function') {
      this.heartbeatTimer.unref();
    }
  }

  private writeEvent(res: Response, event: string, data: unknown): boolean {
    try {
      if (res.writableEnded || res.destroyed) {
        return false;
      }
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      return true;
    } catch {
      return false;
    }
  }

  private matchesFilters(
    log: StreamLogPayload,
    filters: SseClientFilters
  ): boolean {
    if (filters.applicationId && filters.applicationId !== 'ALL') {
      const logAppId =
        log.applicationId &&
        typeof log.applicationId === 'object' &&
        '_id' in log.applicationId
          ? String((log.applicationId as { _id: unknown })._id)
          : log.applicationId
            ? String(log.applicationId)
            : '';
      if (logAppId !== filters.applicationId) {
        return false;
      }
    }

    if (filters.level && filters.level !== 'ALL') {
      const allowed = filters.level
        .split(',')
        .map((lvl) => lvl.trim().toUpperCase())
        .filter(Boolean);
      if (allowed.length > 0 && !allowed.includes(log.level.toUpperCase())) {
        return false;
      }
    }

    return true;
  }

  private normalizeLogPayload(rawLog: unknown): StreamLogPayload | null {
    if (!rawLog || typeof rawLog !== 'object') return null;

    const record =
      'toObject' in rawLog &&
      typeof (rawLog as { toObject?: () => Record<string, unknown> }).toObject ===
        'function'
        ? (rawLog as { toObject: () => Record<string, unknown> }).toObject()
        : (rawLog as Record<string, unknown>);

    const ts = record.timestamp
      ? new Date(record.timestamp as string | Date).toISOString()
      : new Date().toISOString();

    return {
      _id: String(record._id ?? ''),
      applicationId: record.applicationId,
      service: String(record.service ?? ''),
      environment: String(record.environment ?? 'production'),
      level: String(record.level ?? 'INFO'),
      message: String(record.message ?? ''),
      traceId: record.traceId ? String(record.traceId) : undefined,
      metadata: (record.metadata as Record<string, unknown>) ?? {},
      timestamp: ts,
    };
  }
}

export const sseService = new SseBroadcasterService();
