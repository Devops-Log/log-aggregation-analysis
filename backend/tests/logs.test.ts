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

const mockStore = vi.hoisted(() => {
  const users: StoredUser[] = [];
  const applications: StoredApplication[] = [];
  const logs: StoredLog[] = [];

  function makeUserDoc(record: StoredUser, omitPassword = false) {
    const doc: Record<string, unknown> = {
      _id: record._id,
      name: record.name,
      email: record.email,
      role: record.role,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      comparePassword: async (candidate: string) =>
        bcrypt.compare(candidate, record.password),
    };
    if (!omitPassword) doc.password = record.password;
    return doc;
  }

  function makeAppDoc(record: StoredApplication) {
    const doc: Record<string, unknown> = {
      _id: record._id,
      name: record.name,
      environment: record.environment,
      description: record.description,
      owner: record.owner,
      apiKeyHash: record.apiKeyHash,
      apiKeyPrefix: record.apiKeyPrefix,
      isActive: record.isActive,
      lastUsedAt: record.lastUsedAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      populate: async function populate() {
        const ownerUser = users.find((u) => u._id === record.owner);
        if (ownerUser) {
          doc.owner = {
            _id: ownerUser._id,
            name: ownerUser.name,
            email: ownerUser.email,
          };
        }
        return doc;
      },
      save: async function save() {
        record.name = String(doc.name);
        record.environment = doc.environment as StoredApplication['environment'];
        record.description = String(doc.description);
        record.apiKeyHash = String(doc.apiKeyHash);
        record.apiKeyPrefix = String(doc.apiKeyPrefix);
        record.isActive = Boolean(doc.isActive);
        record.updatedAt = new Date();
        return doc;
      },
    };
    return doc;
  }

  function matchesLogFilter(
    record: StoredLog,
    filter: Record<string, unknown>
  ): boolean {
    if (filter.applicationId) {
      if (
        !record.applicationId ||
        String(record.applicationId) !== String(filter.applicationId)
      ) {
        return false;
      }
    }
    if (filter.service && record.service !== filter.service) {
      return false;
    }
    if (filter.environment && record.environment !== filter.environment) {
      return false;
    }
    if (filter.level) {
      if (
        typeof filter.level === 'object' &&
        filter.level !== null &&
        '$in' in filter.level
      ) {
        const allowed = (filter.level as { $in: string[] }).$in;
        if (!allowed.includes(record.level)) return false;
      } else if (record.level !== filter.level) {
        return false;
      }
    }
    if (filter.timestamp && typeof filter.timestamp === 'object') {
      const tsRange = filter.timestamp as { $gte?: Date; $lte?: Date };
      const t = record.timestamp.getTime();
      if (tsRange.$gte && t < tsRange.$gte.getTime()) return false;
      if (tsRange.$lte && t > tsRange.$lte.getTime()) return false;
    }
    if (Array.isArray(filter.$or)) {
      const orMatched = filter.$or.some((clause) => {
        const c = clause as Record<string, { $regex: string; $options?: string }>;
        const [field, spec] = Object.entries(c)[0];
        const regex = new RegExp(spec.$regex, spec.$options || '');
        const value = (record as unknown as Record<string, unknown>)[field];
        return typeof value === 'string' && regex.test(value);
      });
      if (!orMatched) return false;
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
      _id: record._id,
      applicationId: app
        ? {
            _id: app._id,
            name: app.name,
            environment: app.environment,
            apiKeyPrefix: app.apiKeyPrefix,
          }
        : record.applicationId ?? null,
      service: record.service,
      environment: record.environment,
      level: record.level,
      message: record.message,
      traceId: record.traceId,
      metadata: record.metadata,
      timestamp: record.timestamp,
    };
  }

  return {
    reset: () => {
      users.length = 0;
      applications.length = 0;
      logs.length = 0;
    },
    seedUsers: async () => {
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash('password123', salt);
      const now = new Date();
      users.push(
        {
          _id: '507f1f77bcf86cd799439011',
          name: 'Admin Lead',
          email: 'admin@centrallog.local',
          password: hash,
          role: 'admin',
          createdAt: now,
          updatedAt: now,
        },
        {
          _id: '507f1f77bcf86cd799439012',
          name: 'Viewer User',
          email: 'viewer@centrallog.local',
          password: hash,
          role: 'viewer',
          createdAt: now,
          updatedAt: now,
        }
      );
    },
    UserModel: {
      findOne: async (query: { email?: string }) => {
        const found = users.find(
          (u) => u.email === query.email?.toLowerCase()
        );
        return found ? makeUserDoc(found) : null;
      },
      findById: (id: string) => {
        const found = users.find((u) => u._id === id) || null;
        const p = Promise.resolve(found ? makeUserDoc(found) : null);
        return Object.assign(p, {
          select: async (proj: string) =>
            found ? makeUserDoc(found, proj.includes('-password')) : null,
        });
      },
    },
    ApplicationModel: {
      find: (filter: Record<string, unknown> = {}) => {
        const filtered = applications.filter((app) => {
          if (filter.environment && app.environment !== filter.environment) {
            return false;
          }
          if (
            filter.isActive !== undefined &&
            app.isActive !== filter.isActive
          ) {
            return false;
          }
          return true;
        });
        return {
          populate: () => ({
            sort: async () =>
              [...filtered]
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .map((item) => {
                  const doc = makeAppDoc(item);
                  const ownerUser = users.find((u) => u._id === item.owner);
                  if (ownerUser) {
                    doc.owner = {
                      _id: ownerUser._id,
                      name: ownerUser.name,
                      email: ownerUser.email,
                    };
                  }
                  return doc;
                }),
          }),
        };
      },
      findOne: async (query: Record<string, unknown>) => {
        const found = applications.find((app) => {
          if (query.apiKeyHash && app.apiKeyHash !== query.apiKeyHash) {
            return false;
          }
          if (query.name && app.name !== query.name) return false;
          if (query.environment && app.environment !== query.environment) {
            return false;
          }
          return true;
        });
        return found ? makeAppDoc(found) : null;
      },
      findById: (id: string) => {
        const found =
          applications.find((a) => String(a._id) === String(id)) || null;
        const doc = found ? makeAppDoc(found) : null;
        const p = Promise.resolve(doc);
        return Object.assign(p, {
          populate: async () => {
            if (!doc || !found) return null;
            await (doc.populate as () => Promise<unknown>)();
            return doc;
          },
        });
      },
      create: async (payload: {
        name: string;
        environment: StoredApplication['environment'];
        description?: string;
        owner: string;
        apiKeyHash: string;
        apiKeyPrefix: string;
        isActive?: boolean;
      }) => {
        const now = new Date();
        const record: StoredApplication = {
          _id: new (require('mongoose').Types.ObjectId)(),
          name: payload.name,
          environment: payload.environment,
          description: payload.description || '',
          owner: payload.owner,
          apiKeyHash: payload.apiKeyHash,
          apiKeyPrefix: payload.apiKeyPrefix,
          isActive: payload.isActive ?? true,
          lastUsedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        applications.push(record);
        return makeAppDoc(record);
      },
      updateOne: async (
        query: { _id: mongoose.Types.ObjectId },
        update: { $set?: Partial<StoredApplication> }
      ) => {
        const found = applications.find(
          (a) => String(a._id) === String(query._id)
        );
        if (found && update.$set) {
          Object.assign(found, update.$set);
        }
        return { modifiedCount: found ? 1 : 0 };
      },
      findByIdAndDelete: async (id: string) => {
        const idx = applications.findIndex(
          (a) => String(a._id) === String(id)
        );
        if (idx === -1) return null;
        const [removed] = applications.splice(idx, 1);
        return makeAppDoc(removed);
      },
    },
    LogModel: {
      create: async (payload: Omit<StoredLog, '_id'>) => {
        const record: StoredLog = {
          _id: new (require('mongoose').Types.ObjectId)(),
          applicationId: payload.applicationId,
          service: payload.service,
          environment: payload.environment || 'production',
          level: payload.level,
          message: payload.message,
          traceId: payload.traceId,
          metadata: payload.metadata || {},
          timestamp: payload.timestamp || new Date(),
        };
        logs.push(record);
        return record;
      },
      insertMany: async (docs: Array<Omit<StoredLog, '_id'>>) => {
        const created = docs.map((d) => {
          const record: StoredLog = {
            _id: new (require('mongoose').Types.ObjectId)(),
            applicationId: d.applicationId,
            service: d.service,
            environment: d.environment || 'production',
            level: d.level,
            message: d.message,
            traceId: d.traceId,
            metadata: d.metadata || {},
            timestamp: d.timestamp || new Date(),
          };
          logs.push(record);
          return record;
        });
        return created;
      },
      countDocuments: async (filter: Record<string, unknown> = {}) => {
        return logs.filter((l) => matchesLogFilter(l, filter)).length;
      },
      find: (filter: Record<string, unknown> = {}) => {
        let items = logs.filter((l) => matchesLogFilter(l, filter));
        let sortDir = -1;
        let skipCount = 0;
        let limitCount = items.length;

        const chain = {
          select: () => chain,
          populate: () => chain,
          sort: (sortSpec: Record<string, number>) => {
            sortDir = sortSpec.timestamp === 1 ? 1 : -1;
            items = [...items].sort(
              (a, b) =>
                (a.timestamp.getTime() - b.timestamp.getTime()) * sortDir
            );
            return chain;
          },
          skip: (n: number) => {
            skipCount = n;
            return chain;
          },
          limit: (n: number) => {
            limitCount = n;
            const res = items
              .slice(skipCount, skipCount + limitCount)
              .map(populateLogRecord);
            return Object.assign(Promise.resolve(res), {
              lean: async () => res,
            });
          },
        };
        return chain;
      },
      findById: (id: string) => {
        const resolveDoc = () => {
          const found = logs.find((l) => String(l._id) === String(id));
          return found ? populateLogRecord(found) : null;
        };
        const chain = {
          select: () => chain,
          populate: () =>
            Object.assign(Promise.resolve(resolveDoc()), {
              lean: async () => resolveDoc(),
            }),
          lean: async () => resolveDoc(),
        };
        return chain;
      },
    },
  };
});

vi.mock('../src/models/User', () => ({
  User: mockStore.UserModel,
}));

vi.mock('../src/models/Application', () => ({
  Application: mockStore.ApplicationModel,
}));

vi.mock('../src/models/Log', () => ({
  Log: mockStore.LogModel,
}));

vi.mock('../src/config/db', () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../src/config/readiness', () => ({
  databaseReady: vi.fn().mockResolvedValue(true),
}));

import { databaseReady } from '../src/config/readiness';

let app: import('express').Express;
let adminToken: string;
let viewerToken: string;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/centrallog_test';
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_vitest_suite_2026';
  process.env.CORS_ORIGIN = 'http://localhost:5173';

  const serverModule = await import('../src/server');
  app = serverModule.app;
});

beforeEach(async () => {
  mockStore.reset();
  await mockStore.seedUsers();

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

describe('Applications, X-API-Key Ingestion & Log Search API', () => {

  it('keeps liveness available and returns 200 or 503 for database readiness', async () => {
    expect((await request(app).get('/health')).status).toBe(200);
    expect((await request(app).get('/ready')).status).toBe(200);
    vi.mocked(databaseReady).mockResolvedValueOnce(false);
    expect((await request(app).get('/ready')).status).toBe(503);
  });

  it('rejects a valid stream JWT supplied only in the URL', async () => {
    const res = await request(app).get(`/api/v1/logs/stream?token=${encodeURIComponent(viewerToken)}`);
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated log listing', async () => {
    const res = await request(app).get('/api/v1/logs');
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated log metrics', async () => {
    const res = await request(app).get('/api/v1/logs/metrics');
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated log detail requests', async () => {
    const res = await request(app)
      .get('/api/v1/logs/507f1f77bcf86cd799439011');
    expect(res.status).toBe(401);
  });

  it('registers an application, returns raw key once, and hides hash on list', async () => {
    const createRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'payment-api',
        environment: 'production',
        description: 'Stripe billing microservice',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.apiKey).toMatch(/^cl_live_[a-f0-9]{32}$/);
    expect(createRes.body.application.apiKeyPrefix).toBe(
      createRes.body.apiKey.slice(0, 12)
    );
    expect(createRes.body.application.apiKeyHash).toBeUndefined();

    const listRes = await request(app)
      .get('/api/v1/applications')
      .set('Authorization', `Bearer ${viewerToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.applications).toHaveLength(1);
    expect(listRes.body.applications[0].apiKey).toBeUndefined();
    expect(listRes.body.applications[0].apiKeyHash).toBeUndefined();

    const viewerCreateRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ name: 'unauthorized-app', environment: 'staging' });
    expect(viewerCreateRes.status).toBe(403);
  });

  it('validates X-API-Key on ingestion and rejects missing, invalid, or disabled keys', async () => {
    const createRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'checkout-api', environment: 'staging' });

    const appId = createRes.body.application.id as string;
    const rawKey = createRes.body.apiKey as string;

    const missingKey = await request(app)
      .post('/api/v1/logs/ingest')
      .send({ level: 'INFO', message: 'No key provided' });
    expect(missingKey.status).toBe(401);

    const badKey = await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', 'cl_live_00000000000000000000000000000000')
      .send({ level: 'INFO', message: 'Unknown key' });
    expect(badKey.status).toBe(401);

    const validIngest = await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', rawKey)
      .send({
        level: 'DEBUG',
        message: 'Checkout payload validated',
        traceId: 'tr-chk-900',
        metadata: { cartItems: 3 },
      });

    expect(validIngest.status).toBe(201);
    expect(validIngest.body.success).toBe(true);
    expect(String(validIngest.body.log.applicationId)).toBe(appId);
    expect(validIngest.body.log.service).toBe('checkout-api');
    expect(validIngest.body.log.environment).toBe('staging');

    // Disable app and confirm 403
    await request(app)
      .patch(`/api/v1/applications/${appId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });

    const disabledIngest = await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', rawKey)
      .send({ level: 'INFO', message: 'Should be rejected' });
    expect(disabledIngest.status).toBe(403);
  });

  it('rotates API key and invalidates the previous key immediately', async () => {
    const createRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'auth-worker', environment: 'production' });

    const appId = createRes.body.application.id as string;
    const oldKey = createRes.body.apiKey as string;

    const rotateRes = await request(app)
      .post(`/api/v1/applications/${appId}/rotate-key`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(rotateRes.status).toBe(200);
    const newKey = rotateRes.body.apiKey as string;
    expect(newKey).toMatch(/^cl_live_[a-f0-9]{32}$/);
    expect(newKey).not.toBe(oldKey);

    const oldAttempt = await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', oldKey)
      .send({ level: 'INFO', message: 'Old key attempt' });
    expect(oldAttempt.status).toBe(401);

    const newAttempt = await request(app)
      .post('/api/v1/logs/ingest')
      .set('X-API-Key', newKey)
      .send({ level: 'INFO', message: 'New key succeeds' });
    expect(newAttempt.status).toBe(201);
  });

  it('supports batch ingestion and server-side filtering, date range, search, and pagination', async () => {
    const createRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'orders-service', environment: 'production' });

    const appId = createRes.body.application.id as string;
    const apiKey = createRes.body.apiKey as string;

    const batchRes = await request(app)
      .post('/api/v1/logs/ingest/batch')
      .set('X-API-Key', apiKey)
      .send({
        logs: [
          {
            level: 'INFO',
            message: 'Order #101 created',
            traceId: 'tr-101',
            timestamp: '2026-12-01T10:00:00.000Z',
          },
          {
            level: 'WARN',
            message: 'Inventory low for SKU-99',
            traceId: 'tr-102',
            timestamp: '2026-12-02T10:00:00.000Z',
          },
          {
            level: 'ERROR',
            message: 'Database timeout while saving Order #103',
            traceId: 'tr-103',
            timestamp: '2026-12-03T10:00:00.000Z',
            metadata: { queryMs: 5002 },
          },
          {
            level: 'CRITICAL',
            message: 'Payment gateway unreachable for Order #104',
            traceId: 'tr-104',
            timestamp: '2026-12-04T10:00:00.000Z',
          },
        ],
      });

    expect(batchRes.status).toBe(201);
    expect(batchRes.body.insertedCount).toBe(4);

    // Filter by multi-level severity
    const levelRes = await request(app).get(
      '/api/v1/logs?level=ERROR,CRITICAL'
    ).set('Authorization', `Bearer ${viewerToken}`);
    expect(levelRes.status).toBe(200);
    expect(levelRes.body.logs).toHaveLength(2);
    expect(levelRes.body.pagination.total).toBe(2);

    // Filter by date range
    const dateRes = await request(app).get(
      '/api/v1/logs?from=2026-12-02T00:00:00.000Z&to=2026-12-03T23:59:59.000Z'
    ).set('Authorization', `Bearer ${viewerToken}`);
    expect(dateRes.status).toBe(200);
    expect(dateRes.body.logs).toHaveLength(2);

    // Search by keyword / traceId
    const searchRes = await request(app).get('/api/v1/logs?search=timeout').set('Authorization', `Bearer ${viewerToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.logs).toHaveLength(1);
    expect(searchRes.body.logs[0].traceId).toBe('tr-103');

    // Pagination + ascending sort
    const page1 = await request(app).get(
      `/api/v1/logs?applicationId=${appId}&sortBy=timestamp&sortOrder=asc&page=1&limit=2`
    ).set('Authorization', `Bearer ${viewerToken}`);
    expect(page1.status).toBe(200);
    expect(page1.body.logs).toHaveLength(2);
    expect(page1.body.logs[0].traceId).toBe('tr-101');
    expect(page1.body.pagination).toMatchObject({
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false,
    });

    // Fetch single log detail by ID
    const logId = page1.body.logs[0]._id as string;
    const detailRes = await request(app).get(`/api/v1/logs/${logId}`).set('Authorization', `Bearer ${viewerToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.log.traceId).toBe('tr-101');
  });

  it('restricts sample log generation to admin and tags metadata.isSample', async () => {
    const createRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'sample-app', environment: 'development' });
    const appId = createRes.body.application.id as string;

    const viewerSeed = await request(app)
      .post('/api/v1/logs/seed')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ applicationId: appId, count: 5 });
    expect(viewerSeed.status).toBe(403);

    const adminSeed = await request(app)
      .post('/api/v1/logs/seed')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: appId, count: 5 });
    expect(adminSeed.status).toBe(201);
    expect(adminSeed.body.count).toBe(5);
    expect(adminSeed.body.applicationId).toBe(appId);

    const listRes = await request(app).get(
      `/api/v1/logs?applicationId=${appId}`
    ).set('Authorization', `Bearer ${viewerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.logs).toHaveLength(5);
    expect(listRes.body.logs[0].metadata.isSample).toBe(true);
  });
});
