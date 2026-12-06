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
}

interface StoredApplication {
  _id: mongoose.Types.ObjectId;
  name: string;
  environment: 'production' | 'staging' | 'development' | 'testing';
  apiKeyHash: string;
  apiKeyPrefix: string;
  isActive: boolean;
}

interface StoredLog {
  _id: mongoose.Types.ObjectId;
  applicationId?: mongoose.Types.ObjectId;
  service: string;
  environment: string;
  level: string;
  message: string;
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

  function makeRuleDoc(record: StoredAlertRule) {
    const doc: Record<string, unknown> = {
      ...record,
      populate: async () => doc,
      save: async function save() {
        record.isEnabled = Boolean(doc.isEnabled);
        record.name = String(doc.name);
        record.thresholdCount = Number(doc.thresholdCount);
        record.windowMinutes = Number(doc.windowMinutes);
        record.cooldownMinutes = Number(doc.cooldownMinutes);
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
        record.acknowledgedBy = doc.acknowledgedBy as string | null;
        record.acknowledgedAt = doc.acknowledgedAt as Date | null;
        record.resolvedBy = doc.resolvedBy as string | null;
        record.resolvedAt = doc.resolvedAt as Date | null;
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
    },
    seedUsersAndApp: async (rawApiKey: string) => {
      const { hashApiKey } = await import('../src/utils/apiKey');
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash('password123', salt);
      users.push(
        {
          _id: '507f1f77bcf86cd799439011',
          name: 'Admin Lead',
          email: 'admin@centrallog.local',
          password: hash,
          role: 'admin',
        },
        {
          _id: '507f1f77bcf86cd799439012',
          name: 'Viewer User',
          email: 'viewer@centrallog.local',
          password: hash,
          role: 'viewer',
        }
      );

      const appId = new (require('mongoose').Types.ObjectId)();
      applications.push({
        _id: appId,
        name: 'checkout-api',
        environment: 'production',
        apiKeyHash: hashApiKey(rawApiKey),
        apiKeyPrefix: rawApiKey.slice(0, 12),
        isActive: true,
      });
      return appId;
    },
    UserModel: {
      findOne: async (q: { email?: string }) => {
        const found = users.find((u) => u.email === q.email?.toLowerCase());
        if (!found) return null;
        return {
          ...found,
          comparePassword: async (c: string) => bcrypt.compare(c, found.password),
        };
      },
      findById: (id: string) => {
        const found = users.find((u) => u._id === id) ?? null;
        return Object.assign(Promise.resolve(found), {
          select: async () => found,
        });
      },
    },
    ApplicationModel: {
      findOne: async (q: { apiKeyHash?: string }) =>
        applications.find((a) => a.apiKeyHash === q.apiKeyHash) ?? null,
      findById: async (id: string) =>
        applications.find((a) => String(a._id) === String(id)) ?? null,
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    LogModel: {
      create: async (payload: Omit<StoredLog, '_id'>) => {
        const doc: StoredLog = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
        };
        logs.push(doc);
        return doc;
      },
      countDocuments: async (filter: Record<string, unknown>) => {
        return logs.filter((l) => {
          if (filter.level && l.level !== filter.level) return false;
          if (
            filter.applicationId &&
            String(l.applicationId) !== String(filter.applicationId)
          ) {
            return false;
          }
          if (filter.timestamp && typeof filter.timestamp === 'object') {
            const gte = (filter.timestamp as { $gte?: Date }).$gte;
            if (gte && l.timestamp.getTime() < gte.getTime()) return false;
          }
          if (filter.message && typeof filter.message === 'object') {
            const spec = filter.message as { $regex: string; $options?: string };
            if (!new RegExp(spec.$regex, spec.$options).test(l.message)) {
              return false;
            }
          }
          return true;
        }).length;
      },
    },
    AlertRuleModel: {
      find: vi.fn((filter: Record<string, unknown> = {}) => {
        const matched = rules.filter((r) =>
          filter.isEnabled !== undefined ? r.isEnabled === filter.isEnabled : true
        );
        const docs = matched.map(makeRuleDoc);
        const p = Promise.resolve(docs);
        return Object.assign(p, {
          populate: () => ({
            populate: () => ({
              sort: async () => docs,
            }),
          }),
        });
      }),
      findById: async (id: string) => {
        const found = rules.find((r) => String(r._id) === String(id));
        return found ? makeRuleDoc(found) : null;
      },
      create: async (payload: Omit<StoredAlertRule, '_id' | 'createdAt' | 'lastTriggeredAt'>) => {
        const record: StoredAlertRule = {
          _id: new (require('mongoose').Types.ObjectId)(),
          name: payload.name,
          description: payload.description || '',
          applicationId: payload.applicationId ?? null,
          severity: payload.severity,
          keyword: payload.keyword || '',
          thresholdCount: payload.thresholdCount,
          windowMinutes: payload.windowMinutes,
          cooldownMinutes: payload.cooldownMinutes,
          notifyEmail: Boolean(payload.notifyEmail),
          notificationEmail: payload.notificationEmail || '',
          isEnabled: payload.isEnabled ?? true,
          lastTriggeredAt: null,
          createdBy: String(payload.createdBy),
          createdAt: new Date(),
        };
        rules.push(record);
        return makeRuleDoc(record);
      },
      updateOne: async (
        q: { _id: mongoose.Types.ObjectId },
        upd: { $set?: Partial<StoredAlertRule> }
      ) => {
        const found = rules.find((r) => String(r._id) === String(q._id));
        if (found && upd.$set) {
          Object.assign(found, upd.$set);
        }
        return { modifiedCount: found ? 1 : 0 };
      },
      findByIdAndDelete: async (id: string) => {
        const idx = rules.findIndex((r) => String(r._id) === String(id));
        if (idx === -1) return null;
        const [removed] = rules.splice(idx, 1);
        return removed;
      },
    },
    AlertEventModel: {
      create: async (payload: Omit<StoredAlertEvent, '_id'>) => {
        const record: StoredAlertEvent = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
        };
        events.push(record);
        return makeEventDoc(record);
      },
      countDocuments: async (filter: Record<string, unknown> = {}) =>
        events.filter((e) =>
          filter.status ? e.status === filter.status : true
        ).length,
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
      findById: async (id: string) => {
        const found = events.find((e) => String(e._id) === String(id));
        return found ? makeEventDoc(found) : null;
      },
      updateOne: async () => ({ modifiedCount: 1 }),
    },
  };
});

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
vi.mock('../src/config/db', () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

let app: import('express').Express;
let adminToken: string;
let viewerToken: string;
let appId: mongoose.Types.ObjectId;
const RAW_API_KEY = 'cl_live_1234567890abcdef1234567890abcdef';

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/centrallog_test';
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_vitest_suite_2026';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;

  const serverModule = await import('../src/server');
  app = serverModule.app;
});

beforeEach(async () => {
  mockStore.reset();
  appId = await mockStore.seedUsersAndApp(RAW_API_KEY);

  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'admin@centrallog.local',
    password: 'password123',
  });
  adminToken = adminLogin.body.token;

  const viewerLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'viewer@centrallog.local',
    password: 'password123',
  });
  viewerToken = viewerLogin.body.token;
});

describe('Alerting Engine, Rules CRUD, Cooldown & Notifications', () => {
  it('enforces admin RBAC on rule creation and triggers alert once within cooldown', async () => {
    const viewerAttempt = await request(app)
      .post('/api/v1/alerts/rules')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        name: 'Viewer Rule',
        severity: 'ERROR',
        thresholdCount: 3,
        windowMinutes: 15,
        cooldownMinutes: 30,
      });
    expect(viewerAttempt.status).toBe(403);

    const createRuleRes = await request(app)
      .post('/api/v1/alerts/rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Checkout Error Burst',
        applicationId: appId.toString(),
        severity: 'ERROR',
        thresholdCount: 3,
        windowMinutes: 15,
        cooldownMinutes: 30,
        notifyEmail: true,
        notificationEmail: 'oncall@centrallog.local',
      });

    expect(createRuleRes.status).toBe(201);
    const ruleId = createRuleRes.body.rule._id as string;

    // 2 errors -> below threshold (3), no alert triggered
    for (let i = 1; i <= 2; i++) {
      const r = await request(app)
        .post('/api/v1/logs/ingest')
        .set('X-API-Key', RAW_API_KEY)
        .send({ level: 'ERROR', message: `Checkout failure #${i}` });
      expect(r.status).toBe(201);
    }

    let eventsRes = await request(app)
      .get('/api/v1/alerts/events')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.events).toHaveLength(0);
    expect(eventsRes.body.openCount).toBe(0);

    // 3rd error -> reaches threshold, triggers 1 alert event
    await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', RAW_API_KEY)
      .send({ level: 'ERROR', message: 'Checkout failure #3' });

    eventsRes = await request(app)
      .get('/api/v1/alerts/events')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(eventsRes.body.events).toHaveLength(1);
    expect(eventsRes.body.openCount).toBe(1);
    expect(eventsRes.body.events[0]).toMatchObject({
      ruleName: 'Checkout Error Burst',
      severity: 'ERROR',
      matchedCount: 3,
      status: 'open',
      emailDispatched: false, // SMTP unconfigured -> gracefully skipped
    });

    // 4th error -> suppressed by cooldownMinutes (30m), still only 1 alert event
    await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', RAW_API_KEY)
      .send({ level: 'ERROR', message: 'Checkout failure #4' });

    eventsRes = await request(app)
      .get('/api/v1/alerts/events')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(eventsRes.body.events).toHaveLength(1);

    // Acknowledge and resolve workflow
    const eventId = eventsRes.body.events[0]._id as string;
    const ackRes = await request(app)
      .patch(`/api/v1/alerts/events/${eventId}/acknowledge`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.event.status).toBe('acknowledged');

    const resolveRes = await request(app)
      .patch(`/api/v1/alerts/events/${eventId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.event.status).toBe('resolved');

    // Toggle rule
    const toggleRes = await request(app)
      .patch(`/api/v1/alerts/rules/${ruleId}/toggle`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.rule.isEnabled).toBe(false);
  });
});
