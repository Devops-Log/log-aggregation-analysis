import bcrypt from 'bcryptjs';
import http from 'http';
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
  description: string;
  owner: string;
  apiKeyHash: string;
  apiKeyPrefix: string;
  isActive: boolean;
  createdAt: Date;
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

  function getPath(obj: Record<string, unknown>, path: string): unknown {
    return path.split('.').reduce<unknown>((acc, key) => {
      if (acc && typeof acc === 'object' && key in acc) {
        return (acc as Record<string, unknown>)[key];
      }
      return undefined;
    }, obj);
  }

  function evalMatch(record: StoredLog, match: Record<string, unknown>): boolean {
    for (const [field, cond] of Object.entries(match)) {
      const val = getPath(record as unknown as Record<string, unknown>, field);
      if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        const c = cond as { $gte?: Date; $lte?: Date; $lt?: Date };
        if (val instanceof Date) {
          if (c.$gte && val.getTime() < c.$gte.getTime()) return false;
          if (c.$lte && val.getTime() > c.$lte.getTime()) return false;
          if (c.$lt && val.getTime() >= c.$lt.getTime()) return false;
        } else {
          if (String(val) !== String(cond)) return false;
        }
      } else if (String(val) !== String(cond)) {
        return false;
      }
    }
    return true;
  }

  function evalCond(record: StoredLog, expr: unknown): unknown {
    if (typeof expr === 'string' && expr.startsWith('$')) {
      return getPath(record as unknown as Record<string, unknown>, expr.slice(1));
    }
    if (!expr || typeof expr !== 'object') return expr;
    const obj = expr as Record<string, unknown>;
    if ('$eq' in obj) {
      const [a, b] = obj.$eq as [unknown, unknown];
      return evalCond(record, a) === evalCond(record, b);
    }
    if ('$in' in obj) {
      const [a, list] = obj.$in as [unknown, unknown[]];
      return list.includes(evalCond(record, a));
    }
    if ('$and' in obj) {
      return (obj.$and as unknown[]).every((item) => Boolean(evalCond(record, item)));
    }
    if ('$gte' in obj) {
      const [a, b] = obj.$gte as [unknown, Date];
      const v = evalCond(record, a);
      return v instanceof Date && v.getTime() >= new Date(b).getTime();
    }
    if ('$ifNull' in obj) {
      const [a, fallback] = obj.$ifNull as [unknown, unknown];
      const v = evalCond(record, a);
      return v !== undefined && v !== null ? v : fallback;
    }
    if ('$cond' in obj) {
      const [condExpr, ifTrue, ifFalse] = obj.$cond as [
        unknown,
        unknown,
        unknown,
      ];
      return evalCond(record, condExpr)
        ? evalCond(record, ifTrue)
        : evalCond(record, ifFalse);
    }
    return expr;
  }

  function truncateDate(
    date: Date,
    spec: { unit: string; binSize?: number }
  ): Date {
    const d = new Date(date);
    if (spec.unit === 'day') {
      d.setUTCHours(0, 0, 0, 0);
    } else if (spec.unit === 'hour') {
      d.setUTCMinutes(0, 0, 0);
    } else if (spec.unit === 'minute') {
      const bin = spec.binSize || 1;
      d.setUTCMinutes(Math.floor(d.getUTCMinutes() / bin) * bin, 0, 0);
    }
    return d;
  }

  function formatDate(date: Date, fmt: string): string {
    const iso = date.toISOString();
    return fmt === '%Y-%m-%d' ? iso.slice(0, 10) : iso.slice(11, 16);
  }

  function runPipeline(
    inputRecords: StoredLog[],
    pipeline: Array<Record<string, unknown>>
  ): unknown[] {
    let rows: unknown[] = [...inputRecords];

    for (const stage of pipeline) {
      if ('$match' in stage) {
        const m = stage.$match as Record<string, unknown>;
        rows = (rows as StoredLog[]).filter((r) => evalMatch(r, m));
      } else if ('$facet' in stage) {
        const facets = stage.$facet as Record<
          string,
          Array<Record<string, unknown>>
        >;
        const out: Record<string, unknown[]> = {};
        for (const [k, sub] of Object.entries(facets)) {
          out[k] = runPipeline(rows as StoredLog[], sub);
        }
        rows = [out];
      } else if ('$group' in stage) {
        const groupSpec = stage.$group as Record<string, unknown>;
        const idSpec = groupSpec._id;
        const groups = new Map<
          string,
          { idVal: unknown; items: StoredLog[] }
        >();

        for (const rec of rows as StoredLog[]) {
          let idVal: unknown = null;
          if (idSpec && typeof idSpec === 'object' && '$dateTrunc' in idSpec) {
            const dtSpec = idSpec.$dateTrunc as {
              unit: string;
              binSize?: number;
            };
            idVal = truncateDate(rec.timestamp, dtSpec);
          } else if (idSpec && typeof idSpec === 'object') {
            const built: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(idSpec)) {
              built[k] = evalCond(rec, v);
            }
            idVal = built;
          }
          const key =
            idVal instanceof Date
              ? idVal.toISOString()
              : JSON.stringify(idVal);
          if (!groups.has(key)) {
            groups.set(key, { idVal, items: [] });
          }
          groups.get(key)!.items.push(rec);
        }

        const aggregated: Array<Record<string, unknown>> = [];
        for (const { idVal, items } of groups.values()) {
          const out: Record<string, unknown> = { _id: idVal };
          for (const [field, opObj] of Object.entries(groupSpec)) {
            if (field === '_id') continue;
            const op = opObj as Record<string, unknown>;
            if ('$sum' in op) {
              out[field] = items.reduce(
                (acc, item) => acc + Number(evalCond(item, op.$sum) ?? 0),
                0
              );
            } else if ('$addToSet' in op) {
              const set = new Set<unknown>();
              items.forEach((item) => set.add(evalCond(item, op.$addToSet)));
              out[field] = Array.from(set);
            } else if ('$max' in op) {
              let maxVal: Date | null = null;
              for (const item of items) {
                const v = evalCond(item, op.$max) as Date;
                if (!maxVal || v > maxVal) maxVal = v;
              }
              out[field] = maxVal;
            }
          }
          aggregated.push(out);
        }
        rows = aggregated;
      } else if ('$sort' in stage) {
        const sortSpec = stage.$sort as Record<string, number>;
        const [field, dir] = Object.entries(sortSpec)[0];
        rows = [...(rows as Array<Record<string, unknown>>)].sort((a, b) => {
          const va = a[field] instanceof Date ? (a[field] as Date).getTime() : Number(a[field]);
          const vb = b[field] instanceof Date ? (b[field] as Date).getTime() : Number(b[field]);
          return (va - vb) * dir;
        });
      } else if ('$project' in stage) {
        const proj = stage.$project as Record<string, unknown>;
        rows = (rows as Array<Record<string, unknown>>).map((row) => {
          const out: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(proj)) {
            if (v === 0) continue;
            if (v === 1) {
              out[k] = row[k];
            } else if (typeof v === 'string' && v.startsWith('$')) {
              out[k] = row[v.slice(1)];
            } else if (v && typeof v === 'object' && '$dateToString' in v) {
              const spec = v.$dateToString as { format: string; date: string };
              const d = row[spec.date.slice(1)] as Date;
              out[k] = formatDate(d, spec.format);
            }
          }
          return out;
        });
      }
    }

    return rows;
  }

  return {
    reset: () => {
      users.length = 0;
      applications.length = 0;
      logs.length = 0;
    },
    seedAdmin: async () => {
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash('password123', salt);
      users.push({
        _id: '507f1f77bcf86cd799439011',
        name: 'Admin Lead',
        email: 'admin@centrallog.local',
        password: hash,
        role: 'admin',
      });
    },
    seedApplications: (apps: StoredApplication[]) => {
      applications.push(...apps);
    },
    seedLogs: (entries: StoredLog[]) => {
      logs.push(...entries);
    },
    UserModel: {
      findOne: async (query: { email?: string }) => {
        const found = users.find((u) => u.email === query.email?.toLowerCase());
        if (!found) return null;
        return {
          ...found,
          comparePassword: async (candidate: string) =>
            bcrypt.compare(candidate, found.password),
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
      countDocuments: async (filter: Record<string, unknown> = {}) =>
        applications.filter((a) =>
          filter.isActive !== undefined ? a.isActive === filter.isActive : true
        ).length,
      find: (filter: Record<string, unknown> = {}) => {
        const list = () =>
          applications.filter((a) =>
            filter._id ? String(a._id) === String(filter._id) : true
          );
        const chain = {
          select: () => chain,
          sort: () =>
            Object.assign(Promise.resolve(list()), {
              lean: async () => list(),
            }),
        };
        return chain;
      },
      findOne: async (query: { apiKeyHash?: string }) =>
        applications.find((a) => a.apiKeyHash === query.apiKeyHash) ?? null,
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    LogModel: {
      aggregate: async (pipeline: Array<Record<string, unknown>>) =>
        runPipeline(logs, pipeline),
      create: async (payload: Omit<StoredLog, '_id'>) => {
        const doc: StoredLog = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
        };
        logs.push(doc);
        return doc;
      },
      find: (filter: Record<string, unknown> = {}) => {
        const filtered = logs.filter((l) => evalMatch(l, filter));
        const chain = {
          select: () => chain,
          populate: () => chain,
          sort: () => chain,
          limit: (n: number) => {
            const res = [...filtered]
              .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
              .slice(0, n)
              .map((l) => {
                const app = applications.find(
                  (a) => String(a._id) === String(l.applicationId)
                );
                return {
                  ...l,
                  applicationId: app
                    ? {
                        _id: app._id,
                        name: app.name,
                        environment: app.environment,
                        apiKeyPrefix: app.apiKeyPrefix,
                      }
                    : l.applicationId,
                };
              });
            return Object.assign(Promise.resolve(res), {
              lean: async () => res,
            });
          },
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

let app: import('express').Express;
let adminToken: string;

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
  await mockStore.seedAdmin();
  const loginRes = await request(app).post('/api/v1/auth/login').send({
    email: 'admin@centrallog.local',
    password: 'password123',
  });
  adminToken = loginRes.body.token;
});

describe('Analytics Aggregation & Live SSE Endpoints', () => {
  it('requires JWT authentication for analytics routes and validates range parameter', async () => {
    const unauth = await request(app).get('/api/v1/analytics/summary');
    expect(unauth.status).toBe(401);

    const invalidRange = await request(app)
      .get('/api/v1/analytics/summary?range=90d')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidRange.status).toBe(400);
  });

  it('computes exact KPI summary, error rates, severity breakdown, timeseries, and app health', async () => {
    const { hashApiKey } = await import('../src/utils/apiKey');
    const appHealthyId = new mongoose.Types.ObjectId();
    const appCriticalId = new mongoose.Types.ObjectId();
    const now = Date.now();

    mockStore.seedApplications([
      {
        _id: appHealthyId,
        name: 'catalog-api',
        environment: 'production',
        description: 'Product catalog',
        owner: '507f1f77bcf86cd799439011',
        apiKeyHash: hashApiKey('cl_live_11111111111111111111111111111111'),
        apiKeyPrefix: 'cl_live_1111',
        isActive: true,
        createdAt: new Date(now - 3600_000),
      },
      {
        _id: appCriticalId,
        name: 'billing-worker',
        environment: 'production',
        description: 'Billing processor',
        owner: '507f1f77bcf86cd799439011',
        apiKeyHash: hashApiKey('cl_live_22222222222222222222222222222222'),
        apiKeyPrefix: 'cl_live_2222',
        isActive: true,
        createdAt: new Date(now - 1800_000),
      },
    ]);

    // 10 logs total in 24h:
    // catalog-api: 6 INFO (healthy: 0% error)
    // billing-worker: 1 DEBUG, 1 WARN, 1 ERROR, 1 CRITICAL (50% error -> critical)
    // Total errors+critical = 2 / 10 = 20% errorRate
    mockStore.seedLogs([
      ...Array.from({ length: 6 }).map((_, i) => ({
        _id: new mongoose.Types.ObjectId(),
        applicationId: appHealthyId,
        service: 'catalog-api',
        environment: 'production',
        level: 'INFO',
        message: `Catalog read #${i}`,
        metadata: i === 0 ? { isSample: true } : {},
        timestamp: new Date(now - (i + 1) * 10 * 60_000),
      })),
      {
        _id: new mongoose.Types.ObjectId(),
        applicationId: appCriticalId,
        service: 'billing-worker',
        environment: 'production',
        level: 'DEBUG',
        message: 'Job payload parsed',
        metadata: {},
        timestamp: new Date(now - 20 * 60_000),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        applicationId: appCriticalId,
        service: 'billing-worker',
        environment: 'production',
        level: 'WARN',
        message: 'Retry queue growing',
        metadata: {},
        timestamp: new Date(now - 15 * 60_000),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        applicationId: appCriticalId,
        service: 'billing-worker',
        environment: 'production',
        level: 'ERROR',
        message: 'Invoice PDF failed',
        metadata: {},
        timestamp: new Date(now - 10 * 60_000),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        applicationId: appCriticalId,
        service: 'billing-worker',
        environment: 'production',
        level: 'CRITICAL',
        message: 'Billing worker OOM crash',
        metadata: {},
        timestamp: new Date(now - 5 * 60_000),
      },
    ]);

    const summaryRes = await request(app)
      .get('/api/v1/analytics/summary?range=24h')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body).toMatchObject({
      success: true,
      range: '24h',
      totalLogs: 10,
      debugCount: 1,
      infoCount: 6,
      warnCount: 1,
      errorCount: 1,
      criticalCount: 1,
      sampleLogsCount: 1,
      errorRate: 20,
      activeApplications: 2,
    });
    expect(summaryRes.body.severityBreakdown).toEqual([
      { level: 'DEBUG', count: 1 },
      { level: 'INFO', count: 6 },
      { level: 'WARN', count: 1 },
      { level: 'ERROR', count: 1 },
      { level: 'CRITICAL', count: 1 },
    ]);

    const tsRes = await request(app)
      .get('/api/v1/analytics/timeseries?range=24h')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(tsRes.status).toBe(200);
    const totalFromBuckets = (
      tsRes.body.series as Array<{ total: number; errors: number }>
    ).reduce((acc, item) => acc + item.total, 0);
    expect(totalFromBuckets).toBe(10);

    const appsRes = await request(app)
      .get('/api/v1/analytics/applications?range=24h')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(appsRes.status).toBe(200);
    const appsList = appsRes.body.applications as Array<{
      name: string;
      totalLogs: number;
      errorRate: number;
      healthStatus: string;
    }>;
    const healthyApp = appsList.find((a) => a.name === 'catalog-api');
    const criticalApp = appsList.find((a) => a.name === 'billing-worker');
    expect(healthyApp).toMatchObject({
      totalLogs: 6,
      errorRate: 0,
      healthStatus: 'healthy',
    });
    expect(criticalApp).toMatchObject({
      totalLogs: 4,
      errorRate: 50,
      healthStatus: 'critical',
    });

    const recentRes = await request(app)
      .get('/api/v1/analytics/recent-activity?limit=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(recentRes.status).toBe(200);
    expect(recentRes.body.logs).toHaveLength(2);
    expect(recentRes.body.logs[0].level).toBe('CRITICAL');
  });

  it('streams live ingested logs over SSE with required headers', async () => {
    const { hashApiKey } = await import('../src/utils/apiKey');
    const rawKey = 'cl_live_abcdefabcdefabcdefabcdefabcdef12';
    const appId = new mongoose.Types.ObjectId();

    mockStore.seedApplications([
      {
        _id: appId,
        name: 'stream-app',
        environment: 'production',
        description: 'SSE test app',
        owner: '507f1f77bcf86cd799439011',
        apiKeyHash: hashApiKey(rawKey),
        apiKeyPrefix: 'cl_live_abcd',
        isActive: true,
        createdAt: new Date(),
      },
    ]);

    const server = app.listen(0);
    const address = server.address() as { port: number };

    try {
      const receivedEvents: string[] = [];

      await new Promise<void>((resolve, reject) => {
        const req = http.get(
          `http://127.0.0.1:${address.port}/api/v1/logs/stream`,
          {
            headers: {
              Authorization: `Bearer ${adminToken}`,
            },
          },
          (res) => {
            try {
              expect(res.statusCode).toBe(200);
              expect(res.headers['content-type']).toContain('text/event-stream');
              expect(res.headers['cache-control']).toContain('no-cache');
              expect(res.headers['x-accel-buffering']).toBe('no');
            } catch (err) {
              req.destroy();
              reject(err);
              return;
            }

            let triggeredIngest = false;
            res.on('data', (chunk: Buffer) => {
              const text = chunk.toString('utf8');
              receivedEvents.push(text);

              if (!triggeredIngest && text.includes('event: connected')) {
                triggeredIngest = true;
                void request(server)
                  .post('/api/v1/logs/ingest')
                  .set('X-API-Key', rawKey)
                  .send({
                    level: 'ERROR',
                    message: 'Live SSE test failure event',
                    traceId: 'tr-sse-1',
                  })
                  .then(() => undefined);
              }

              if (receivedEvents.join('').includes('Live SSE test failure event')) {
                res.destroy();
                req.destroy();
                resolve();
              }
            });
          }
        );

        req.on('error', (err) => {
          if (!receivedEvents.join('').includes('Live SSE test failure event')) {
            reject(err);
          }
        });
      });

      const fullStream = receivedEvents.join('');
      expect(fullStream).toContain('event: connected');
      expect(fullStream).toContain('event: log');
      expect(fullStream).toContain('Live SSE test failure event');
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
