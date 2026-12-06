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

interface StoredLog {
  _id: mongoose.Types.ObjectId;
  service: string;
  environment: string;
  level: string;
  message: string;
  traceId?: string;
  metadata: Record<string, unknown>;
  timestamp: Date;
}

interface StoredAuditLog {
  _id: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
  actorEmail: string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: Record<string, unknown>;
  timestamp: Date;
}

const mockStore = vi.hoisted(() => {
  const users: StoredUser[] = [];
  const logs: StoredLog[] = [];
  const auditLogs: StoredAuditLog[] = [];

  function makeUserDoc(record: StoredUser, omitPassword = false) {
    const doc: Record<string, unknown> = {
      _id: record._id,
      name: record.name,
      email: record.email,
      role: record.role,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      comparePassword: async (c: string) => bcrypt.compare(c, record.password),
      save: async function save() {
        record.role = doc.role as StoredUser['role'];
        record.updatedAt = new Date();
        return doc;
      },
    };
    if (!omitPassword) doc.password = record.password;
    return doc;
  }

  return {
    reset: () => {
      users.length = 0;
      logs.length = 0;
      auditLogs.length = 0;
    },
    seedData: async () => {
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

      logs.push(
        {
          _id: new (require('mongoose').Types.ObjectId)(),
          service: 'billing-api',
          environment: 'production',
          level: 'ERROR',
          message: 'Charge failed, "card_declined" for customer',
          traceId: 'tr-exp-1',
          metadata: { code: 'card_declined' },
          timestamp: new Date('2026-12-05T10:00:00.000Z'),
        },
        {
          _id: new (require('mongoose').Types.ObjectId)(),
          service: 'billing-api',
          environment: 'production',
          level: 'INFO',
          message: 'Invoice synced',
          traceId: 'tr-exp-2',
          metadata: {},
          timestamp: new Date('2026-12-05T11:00:00.000Z'),
        }
      );
    },
    UserModel: {
      find: (filter: Record<string, unknown> = {}) => {
        const filtered = users.filter((u) =>
          filter.role ? u.role === filter.role : true
        );
        return {
          select: (proj: string) => ({
            sort: async () =>
              filtered.map((u) =>
                makeUserDoc(u, proj.includes('-password'))
              ),
          }),
        };
      },
      findOne: async (q: { email?: string }) => {
        const found = users.find((u) => u.email === q.email?.toLowerCase());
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
      findByIdAndDelete: async (id: string) => {
        const idx = users.findIndex((u) => u._id === id);
        if (idx === -1) return null;
        const [removed] = users.splice(idx, 1);
        return removed;
      },
    },
    LogModel: {
      countDocuments: async (filter: Record<string, unknown> = {}) =>
        logs.filter((l) => (filter.level ? l.level === filter.level : true))
          .length,
      aggregate: vi.fn(async () => [
        { _id: 'ERROR', count: 1 },
        { _id: 'INFO', count: 1 },
      ]),
      find: (filter: Record<string, unknown> = {}) => {
        const filtered = logs.filter((l) =>
          filter.level ? l.level === filter.level : true
        );
        const chain = {
          populate: () => chain,
          sort: () => chain,
          limit: async () => filtered,
        };
        return chain;
      },
    },
    AuditLogModel: {
      create: vi.fn(async (payload: Omit<StoredAuditLog, '_id'>) => {
        const doc: StoredAuditLog = {
          _id: new (require('mongoose').Types.ObjectId)(),
          ...payload,
        };
        auditLogs.push(doc);
        return doc;
      }),
      countDocuments: async (filter: Record<string, unknown> = {}) =>
        auditLogs.filter((a) =>
          filter.action ? a.action === filter.action : true
        ).length,
      find: (filter: Record<string, unknown> = {}) => {
        const filtered = auditLogs.filter((a) =>
          filter.action ? a.action === filter.action : true
        );
        const chain = {
          sort: () => chain,
          skip: () => chain,
          limit: async () => [...filtered].reverse(),
        };
        return chain;
      },
    },
  };
});

vi.mock('../src/models/User', () => ({ User: mockStore.UserModel }));
vi.mock('../src/models/Log', () => ({ Log: mockStore.LogModel }));
vi.mock('../src/models/AuditLog', () => ({
  AuditLog: mockStore.AuditLogModel,
}));
vi.mock('../src/config/db', () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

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
  await mockStore.seedData();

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

describe('Reports Export & Admin RBAC Integration API', () => {
  it('exports properly escaped CSV and JSON attachments with preview counts', async () => {
    const unauth = await request(app).get('/api/v1/reports/export?format=csv');
    expect(unauth.status).toBe(401);

    const previewRes = await request(app)
      .get('/api/v1/reports/preview')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.totalCount).toBe(2);

    const csvRes = await request(app)
      .get('/api/v1/reports/export?format=csv')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.headers['content-disposition']).toContain(
      'attachment; filename="centrallog-export-'
    );
    expect(csvRes.text).toContain(
      'id,timestamp,level,application,service,environment,traceId,message,metadata'
    );
    expect(csvRes.text).toContain('"Charge failed, ""card_declined"" for customer"');

    const jsonRes = await request(app)
      .get('/api/v1/reports/export?format=json&level=ERROR')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers['content-type']).toContain('application/json');
    expect(jsonRes.headers['content-disposition']).toContain('.json"');
    const parsed = JSON.parse(jsonRes.text);
    expect(parsed.count).toBe(1);
    expect(parsed.logs[0].level).toBe('ERROR');
  });

  it('enforces admin-only RBAC on /api/v1/admin/* and logs audit trail on role updates and deletions', async () => {
    const viewerUsers = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerUsers.status).toBe(403);

    const viewerRoleUpdate = await request(app)
      .patch('/api/v1/admin/users/507f1f77bcf86cd799439012/role')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ role: 'admin' });
    expect(viewerRoleUpdate.status).toBe(403);

    const viewerAudit = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerAudit.status).toBe(403);

    // Self-demotion prevented
    const selfDemote = await request(app)
      .patch('/api/v1/admin/users/507f1f77bcf86cd799439011/role')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'viewer' });
    expect(selfDemote.status).toBe(400);

    // Admin promotes viewer
    const promoteRes = await request(app)
      .patch('/api/v1/admin/users/507f1f77bcf86cd799439012/role')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'admin' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.user.role).toBe('admin');

    // Admin deletes target user
    const deleteRes = await request(app)
      .delete('/api/v1/admin/users/507f1f77bcf86cd799439012')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);

    // Audit trail recorded both actions
    const auditRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.auditLogs).toHaveLength(2);
    expect(auditRes.body.auditLogs[0].action).toBe('USER_DELETED');
    expect(auditRes.body.auditLogs[1].action).toBe('USER_ROLE_UPDATED');
  });
});
