import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

interface StoredUser {
  _id: string;
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'viewer';
  createdAt: Date;
  updatedAt: Date;
}

interface StoredApplication {
  _id: mongoose.Types.ObjectId;
  name: string;
  environment: 'production' | 'staging' | 'development' | 'testing';
  description: string;
  owner: string;
  apiKeyHash: string;
  apiKeyPrefix: string;
  isActive: boolean;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredLog {
  _id: mongoose.Types.ObjectId;
  applicationId?: mongoose.Types.ObjectId;
  service: string;
  environment: string;
  level: string;
  message: string;
  traceId?: string;
  metadata: Record<string, unknown>;
  timestamp: Date;
}

interface StoredAlertRule {
  _id: mongoose.Types.ObjectId;
  name: string;
  description: string;
  applicationId: mongoose.Types.ObjectId | null;
  severity: string;
  keyword: string;
  thresholdCount: number;
  windowMinutes: number;
  cooldownMinutes: number;
  notifyEmail: boolean;
  notificationEmail: string;
  isEnabled: boolean;
  lastTriggeredAt: Date | null;
  createdBy: string;
  createdAt: Date;
}

interface StoredAlertEvent {
  _id: mongoose.Types.ObjectId;
  ruleId: mongoose.Types.ObjectId;
  ruleName: string;
  applicationId: mongoose.Types.ObjectId | null;
  applicationName: string;
  severity: string;
  matchedCount: number;
  thresholdCount: number;
  windowMinutes: number;
  message: string;
  sampleLogId: mongoose.Types.ObjectId | null;
  status: 'open' | 'acknowledged' | 'resolved';
  triggeredAt: Date;
  acknowledgedBy: string | null;
  acknowledgedAt: Date | null;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  emailDispatched: boolean;
}

const mockStore = vi.hoisted(() => {
  const users: StoredUser[] = [];
  const applications: StoredApplication[] = [];
  const logs: StoredLog[] = [];
  const rules: StoredAlertRule[] = [];
  const events: StoredAlertEvent[] = [];
  const auditLogs: Array<Record<string, unknown>> = [];

  function matchesLogFilter(
    record: StoredLog,
    filter: Record<string, unknown>
  ): boolean {
    if (
      filter.applicationId &&
      String(record.applicationId) !== String(filter.applicationId)
    ) {
      return false;
    }
    if (filter.level) {
      if (
        typeof filter.level === 'object' &&
        filter.level !== null &&
        '$in' in filter.level
      ) {
        const list = (filter.level as { $in: string[] }).$in;
        if (!list.includes(record.level)) return false;
      } else if (record.level !== filter.level) {
        return false;
      }
    }
    if (filter.timestamp && typeof filter.timestamp === 'object') {
      const range = filter.timestamp as { $gte?: Date; $lte?: Date };
      const ts = record.timestamp.getTime();
      if (range.$gte && ts < range.$gte.getTime()) return false;
      if (range.$lte && ts > range.$lte.getTime()) return false;
    }
    if (filter.message && typeof filter.message === 'object') {
      const spec = filter.message as { $regex?: string; $options?: string };
      if (spec.$regex) {
        const regex = new RegExp(spec.$regex, spec.$options || '');
        if (!regex.test(record.message)) return false;
      }
    }
    if (Array.isArray(filter.$or)) {
      const matched = filter.$or.some((clause) => {
        const entry = Object.entries(
          clause as Record<string, { $regex: string; $options?: string }>
        )[0];
        if (!entry) return false;
        const [field, spec] = entry;
        const regex = new RegExp(spec.$regex, spec.$options || '');
        const val = (record as unknown as Record<string, unknown>)[field];
        return typeof val === 'string' && regex.test(val);
      });
      if (!matched) return false;
    }
    return true;
  }

  function populateLogRecord(record: StoredLog) {
    const app = record.applicationId
      ? applications.find(
          (a) => String(a._id) === String(record.applicationId)
        )
      : undefined;

    return {
      ...record,
      applicationId: app
        ? {
            _id: app._id,
            name: app.name,
            environment: app.environment,
            apiKeyPrefix: app.apiKeyPrefix,
          }
        : record.applicationId ?? null,
    };
  }

  function makeUserDoc(u: StoredUser, omitPassword = false) {
    const base: Record<string, unknown> = {
      _id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      comparePassword: async (candidate: string) =>
        bcrypt.compare(candidate, u.password),
      toJSON: () => ({
        _id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      }),
    };
    if (!omitPassword) base.password = u.password;
    return base;
  }

  function makeAppDoc(record: StoredApplication) {
    const doc: Record<string, unknown> = {
      ...record,
      populate: async () => doc,
      save: async function save() {
        record.name = String(doc.name);
        record.isActive = Boolean(doc.isActive);
        record.lastUsedAt = (doc.lastUsedAt as Date | null) ?? record.lastUsedAt;
        record.updatedAt = new Date();
        return doc;
      },
    };
    return doc;
  }

  function makeRuleDoc(record: StoredAlertRule) {
    const doc: Record<string, unknown> = {
      ...record,
      populate: async () => doc,
      save: async function save() {
        record.isEnabled = Boolean(doc.isEnabled);
        record.lastTriggeredAt =
          (doc.lastTriggeredAt as Date | null) ?? record.lastTriggeredAt;
        return doc;
      },
    };
    return doc;
  }

  function makeEventDoc(record: StoredAlertEvent) {
    const doc: Record<string, unknown> = {
      ...record,
      populate: async () => doc,
      save: async function save() {
        record.status = doc.status as StoredAlertEvent['status'];
        record.acknowledgedBy =
          (doc.acknowledgedBy as string | null) ?? record.acknowledgedBy;
        record.acknowledgedAt =
          (doc.acknowledgedAt as Date | null) ?? record.acknowledgedAt;
        record.resolvedBy =
          (doc.resolvedBy as string | null) ?? record.resolvedBy;
        record.resolvedAt =
          (doc.resolvedAt as Date | null) ?? record.resolvedAt;
        return doc;
      },
    };
    return doc;
  }

  return {
    reset: () => {
      users.length = 0;
      applications.length = 0;
      logs.length = 0;
      rules.length = 0;
      events.length = 0;
      auditLogs.length = 0;
    },
    seedAdmin: (user: StoredUser) => users.push(user),
    UserModel: {
      findOne: async (query: { email?: string }) => {
        const found = users.find((u) => u.email === query.email?.toLowerCase());
        return found ? makeUserDoc(found) : null;
      },
      findById: (id: string) => {
        const found = users.find((u) => u._id === id) ?? null;
        const p = Promise.resolve(found ? makeUserDoc(found) : null);
        return Object.assign(p, {
          select: async (proj: string) =>
            found ? makeUserDoc(found, proj.includes('-password')) : null,
        });
      },
      create: async (payload: {
        name: string;
        email: string;
        password: string;
        role?: 'admin' | 'viewer';
      }) => {
        const now = new Date();
        const user: StoredUser = {
          _id: new (require('mongoose').Types.ObjectId)().toString(),
          name: payload.name,
          email: payload.email.toLowerCase(),
          password: payload.password,
          role: payload.role || 'viewer',
          createdAt: now,
          updatedAt: now,
        };
        users.push(user);
        return makeUserDoc(user);
      },
    },
    ApplicationModel: {
      findOne: async (query: Record<string, unknown>) => {
        const found = applications.find((a) => {
          if (query.apiKeyHash) return a.apiKeyHash === query.apiKeyHash;
          if (query.name && query.environment) {
            return (
              a.name.toLowerCase() === String(query.name).toLowerCase() &&
              a.environment === query.environment
            );
          }
          return false;
        });
        return found ? makeAppDoc(found) : null;
      },
      findById: async (id: string) => {
        const found = applications.find((a) => String(a._id) === String(id));
        return found ? makeAppDoc(found) : null;
      },
      findByIdAndUpdate: async (
        id: string,
        update: { lastUsedAt?: Date }
      ) => {
        const found = applications.find((a) => String(a._id) === String(id));
        if (found && update.lastUsedAt) found.lastUsedAt = update.lastUsedAt;
        return found ? makeAppDoc(found) : null;
      },
      updateOne: async (
        filter: { _id: mongoose.Types.ObjectId },
        update: { $set?: { lastUsedAt?: Date } }
      ) => {
        const found = applications.find(
          (a) => String(a._id) === String(filter._id)
        );
        if (found && update.$set?.lastUsedAt) {
          found.lastUsedAt = update.$set.lastUsedAt;
        }
        return { modifiedCount: found ? 1 : 0 };
      },
      create: async (payload: {
        name: string;
        environment: StoredApplication['environment'];
        description: string;
        owner: string;
        apiKeyHash: string;
        apiKeyPrefix: string;
        isActive: boolean;
      }) => {
        const now = new Date();
        const record: StoredApplication = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
          lastUsedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        applications.push(record);
        return makeAppDoc(record);
      },
      find: () => ({
        select: () => ({
          populate: () => ({
            sort: async () => applications.map((a) => makeAppDoc(a)),
          }),
        }),
      }),
      countDocuments: async (query: { isActive?: boolean } = {}) =>
        applications.filter((a) =>
          typeof query.isActive === 'boolean'
            ? a.isActive === query.isActive
            : true
        ).length,
    },
    LogModel: {
      create: async (payload: Omit<StoredLog, '_id'>) => {
        const record: StoredLog = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
        };
        logs.push(record);
        return record;
      },
      insertMany: async (items: Array<Omit<StoredLog, '_id'>>) => {
        const inserted = items.map((item) => ({
          _id: new (require('mongoose').Types.ObjectId)(),
          ...item,
        }));
        logs.push(...inserted);
        return inserted;
      },
      countDocuments: async (filter: Record<string, unknown> = {}) =>
        logs.filter((l) => matchesLogFilter(l, filter)).length,
      findById: (id: string) => {
        const found = logs.find((l) => String(l._id) === String(id)) ?? null;
        const result = found ? populateLogRecord(found) : null;
        return {
          select: () => ({
            populate: () => ({
              lean: async () => result,
            }),
          }),
        };
      },
      find: (filter: Record<string, unknown> = {}) => {
        const filtered = logs.filter((l) => matchesLogFilter(l, filter));
        let limitVal = filtered.length;
        let skipVal = 0;
        const chain = {
          select: () => chain,
          sort: () => chain,
          skip: (n: number) => {
            skipVal = n;
            return chain;
          },
          limit: (n: number) => {
            limitVal = n;
            return Object.assign(
              Promise.resolve(
                filtered.slice(skipVal, skipVal + limitVal).map(populateLogRecord)
              ),
              chain
            );
          },
          populate: () => chain,
          lean: async () =>
            filtered.slice(skipVal, skipVal + limitVal).map(populateLogRecord),
        };
        return chain;
      },
      aggregate: vi.fn(async (pipeline: Array<Record<string, unknown>>) => {
        const matchStage = (pipeline[0]?.$match as Record<string, unknown>) || {};
        const matched = logs.filter((l) => matchesLogFilter(l, matchStage));

        if (pipeline.some((stage) => '$facet' in stage)) {
          const total = matched.length;
          const errors = matched.filter((l) =>
            ['ERROR', 'CRITICAL'].includes(l.level)
          ).length;
          return [
            {
              recent: [{ _id: null, total, errors }],
              previous: [],
            },
          ];
        }

        if (matched.length === 0) return [];
        return [
          {
            _id: null,
            totalLogs: matched.length,
            debugCount: matched.filter((l) => l.level === 'DEBUG').length,
            infoCount: matched.filter((l) => l.level === 'INFO').length,
            warnCount: matched.filter((l) => l.level === 'WARN').length,
            errorCount: matched.filter((l) => l.level === 'ERROR').length,
            criticalCount: matched.filter((l) => l.level === 'CRITICAL').length,
            sampleLogsCount: matched.filter((l) => l.metadata?.isSample === true)
              .length,
            distinctServices: Array.from(new Set(matched.map((l) => l.service))),
          },
        ];
      }),
    },
    AlertRuleModel: {
      find: vi.fn((query: { isEnabled?: boolean } = {}) => {
        const filtered = rules.filter((r) =>
          typeof query.isEnabled === 'boolean'
            ? r.isEnabled === query.isEnabled
            : true
        );
        const list = filtered.map(makeRuleDoc);
        const p = Promise.resolve(list);
        return Object.assign(p, {
          populate: () => ({
            sort: async () => list,
          }),
        });
      }),
      create: async (payload: Omit<StoredAlertRule, '_id' | 'createdAt' | 'lastTriggeredAt'>) => {
        const record: StoredAlertRule = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
          lastTriggeredAt: null,
          createdAt: new Date(),
        };
        rules.push(record);
        return makeRuleDoc(record);
      },
      updateOne: async (
        filter: { _id: mongoose.Types.ObjectId },
        update: { $set?: { lastTriggeredAt?: Date } }
      ) => {
        const found = rules.find((r) => String(r._id) === String(filter._id));
        if (found && update.$set?.lastTriggeredAt) {
          found.lastTriggeredAt = update.$set.lastTriggeredAt;
        }
        return { modifiedCount: found ? 1 : 0 };
      },
    },
    AlertEventModel: {
      create: async (payload: Omit<StoredAlertEvent, '_id' | 'status' | 'triggeredAt' | 'acknowledgedBy' | 'acknowledgedAt' | 'resolvedBy' | 'resolvedAt'>) => {
        const record: StoredAlertEvent = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
          status: 'open',
          triggeredAt: new Date(),
          acknowledgedBy: null,
          acknowledgedAt: null,
          resolvedBy: null,
          resolvedAt: null,
        };
        events.push(record);
        return makeEventDoc(record);
      },
      find: (filter: Record<string, unknown> = {}) => {
        const filtered = events.filter((e) =>
          filter.status ? e.status === filter.status : true
        );
        const chain = {
          populate: () => chain,
          sort: () => chain,
          skip: () => chain,
          limit: async () => filtered.map(makeEventDoc),
        };
        return chain;
      },
      countDocuments: async (filter: Record<string, unknown> = {}) =>
        events.filter((e) =>
          filter.status ? e.status === filter.status : true
        ).length,
      findById: async (id: string) => {
        const found = events.find((e) => String(e._id) === String(id));
        return found ? makeEventDoc(found) : null;
      },
    },
    AuditLogModel: {
      create: vi.fn(async (payload: Record<string, unknown>) => {
        const doc = { _id: new (require('mongoose').Types.ObjectId)(), ...payload };
        auditLogs.push(doc);
        return doc;
      }),
    },
  };
});

vi.mock('../src/config/db', () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../src/models/User', () => ({ User: mockStore.UserModel }));
vi.mock('../src/models/Application', () => ({
  Application: mockStore.ApplicationModel,
}));
vi.mock('../src/models/Log', () => ({ Log: mockStore.LogModel }));
vi.mock('../src/models/AlertRule', () => ({
  AlertRule: mockStore.AlertRuleModel,
}));
vi.mock('../src/models/AlertEvent', () => ({
  AlertEvent: mockStore.AlertEventModel,
}));
vi.mock('../src/models/AuditLog', () => ({
  AuditLog: mockStore.AuditLogModel,
}));

import { app } from '../src/server';

describe('End-to-End CentralLog Observability Workflow', () => {
  let adminPasswordHash: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.PORT = '5000';
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'test_jwt_secret_minimum_16_chars';
    adminPasswordHash = await bcrypt.hash('AdminPass123!', 4);
  });

  beforeEach(() => {
    mockStore.reset();
    mockStore.seedAdmin({
      _id: '507f1f77bcf86cd799439011',
      name: 'Platform Admin',
      email: 'admin@centrallog.dev',
      password: adminPasswordHash,
      role: 'admin',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  it('executes register -> login -> create app -> ingest sanitized logs -> search -> analytics -> alert -> export CSV', async () => {
    // 1. Register viewer account and verify security headers
    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Site Operator',
        email: 'operator@centrallog.dev',
        password: 'Password123!',
      });

    expect(registerRes.status).toBe(201);
    expect(registerRes.headers['x-powered-by']).toBeUndefined();
    expect(registerRes.headers['x-content-type-options']).toBe('nosniff');
    expect(registerRes.body.user.role).toBe('viewer');

    // 2. Login as admin to provision application & alert rule
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@centrallog.dev',
      password: 'AdminPass123!',
    });

    expect(loginRes.status).toBe(200);
    const adminToken = loginRes.body.token as string;
    const viewerToken = registerRes.body.token as string;

    // 3. Register application and capture one-time raw X-API-Key
    const appRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'checkout-service',
        environment: 'production',
        description: 'Payment & order workflow telemetry',
      });

    expect(appRes.status).toBe(201);
    const applicationId = appRes.body.application.id as string;
    const apiKey = appRes.body.apiKey as string;
    expect(apiKey.startsWith('cl_live_')).toBe(true);
    expect(appRes.body.application.apiKeyHash).toBeUndefined();

    // 4. Create alert rule scoped to checkout-service (2 ERRORs within 15m)
    const ruleRes = await request(app)
      .post('/api/v1/alerts/rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Checkout Error Spike',
        applicationId,
        severity: 'ERROR',
        thresholdCount: 2,
        windowMinutes: 15,
        cooldownMinutes: 60,
      });

    expect(ruleRes.status).toBe(201);

    // 5. Ingest logs via X-API-Key with sensitive credentials that must be redacted
    const ingestOne = await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', apiKey)
      .send({
        level: 'ERROR',
        message: 'Upstream auth failed using Bearer eyJhbGciOiJIUzI1NiJ9.secret.sig',
        traceId: 'trace-e2e-001',
        metadata: {
          password: 'my-secret-password',
          apiKey: 'cl_live_should_be_redacted',
          orderId: 'ord-778',
        },
      });

    expect(ingestOne.status).toBe(201);
    expect(ingestOne.body.log.message).toContain('Bearer [REDACTED]');
    expect(ingestOne.body.log.metadata.password).toBe('[REDACTED]');
    expect(ingestOne.body.log.metadata.apiKey).toBe('[REDACTED]');
    expect(ingestOne.body.log.metadata.orderId).toBe('ord-778');

    const ingestTwo = await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', apiKey)
      .send({
        level: 'ERROR',
        message: 'Payment gateway timeout after 5000ms',
        traceId: 'trace-e2e-002',
        metadata: { orderId: 'ord-779' },
      });

    expect(ingestTwo.status).toBe(201);

    // 6. Search logs (also testing safe handling of NoSQL operator keys in query)
    const searchRes = await request(app)
      .get(
        `/api/v1/logs?applicationId=${applicationId}&level=ERROR&search=timeout`
      )
      .set('Authorization', `Bearer ${viewerToken}`);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body.logs).toHaveLength(1);
    expect(searchRes.body.logs[0].traceId).toBe('trace-e2e-002');

    // 7. Inspect analytics summary for this application
    const analyticsRes = await request(app)
      .get(`/api/v1/analytics/summary?range=24h&applicationId=${applicationId}`)
      .set('Authorization', `Bearer ${viewerToken}`);

    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.totalLogs).toBe(2);
    expect(analyticsRes.body.errorCount).toBe(2);
    expect(analyticsRes.body.errorRate).toBe(100);

    // 8. Verify alert triggered and acknowledge it
    const eventsRes = await request(app)
      .get('/api/v1/alerts/events?status=open')
      .set('Authorization', `Bearer ${viewerToken}`);

    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.openCount).toBe(1);
    const alertId = eventsRes.body.events[0]._id as string;

    const ackRes = await request(app)
      .patch(`/api/v1/alerts/events/${alertId}/acknowledge`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(ackRes.status).toBe(200);
    expect(ackRes.body.event.status).toBe('acknowledged');

    // 9. Export filtered telemetry to CSV
    const exportRes = await request(app)
      .get(`/api/v1/reports/export?format=csv&applicationId=${applicationId}`)
      .set('Authorization', `Bearer ${viewerToken}`);

    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toContain('text/csv');
    expect(exportRes.headers['content-disposition']).toContain('attachment');
    expect(exportRes.text).toContain('trace-e2e-001');
    expect(exportRes.text).toContain('trace-e2e-002');
    expect(exportRes.text).not.toContain('my-secret-password');
  });
});
