import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

interface StoredUser {
  _id: string;
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'viewer';
  avatarUrl?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const mockStore = vi.hoisted(() => {
  const users: StoredUser[] = [];
  let seq = 1;

  function makeDoc(record: StoredUser, omitPassword = false) {
    const base: Record<string, unknown> = {
      _id: record._id,
      name: record.name,
      email: record.email,
      role: record.role,
      avatarUrl: record.avatarUrl ?? null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      comparePassword: async (candidate: string) =>
        bcrypt.compare(candidate, record.password),
      save: async function save(this: Record<string, unknown>) {
        if (typeof this.name === 'string') {
          record.name = this.name;
        }
        if (this.avatarUrl === null || typeof this.avatarUrl === 'string') {
          record.avatarUrl = this.avatarUrl;
        }
        if (
          typeof this.password === 'string' &&
          this.password !== record.password
        ) {
          const salt = await bcrypt.genSalt(10);
          record.password = await bcrypt.hash(this.password, salt);
        }
        record.updatedAt = new Date();
        return makeDoc(record);
      },
    };

    if (!omitPassword) {
      base.password = record.password;
    }

    return base;
  }

  return {
    reset: () => {
      users.length = 0;
      seq = 1;
    },
    seedAdmin: async (name: string, email: string, password: string) => {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      const now = new Date();
      const record: StoredUser = {
        _id: `usr_${seq++}`,
        name,
        email: email.toLowerCase(),
        password: hashedPassword,
        role: 'admin',
        createdAt: now,
        updatedAt: now,
      };
      users.push(record);
      return record;
    },
    UserModel: {
      findOne: async (query: { email?: string }) => {
        const email = query.email?.toLowerCase();
        const found = users.find((u) => u.email === email);
        return found ? makeDoc(found) : null;
      },
      findById: (id: string) => {
        const found = users.find((u) => u._id === id) || null;
        const resultPromise = Promise.resolve(found ? makeDoc(found) : null);

        return Object.assign(resultPromise, {
          select: async (projection: string) => {
            if (!found) return null;
            return makeDoc(found, projection.includes('-password'));
          },
        });
      },
      find: () => ({
        select: (projection: string) => ({
          sort: async () =>
            [...users]
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
              .map((u) => makeDoc(u, projection.includes('-password'))),
        }),
      }),
      create: async (payload: {
        name: string;
        email: string;
        password: string;
        role?: 'admin' | 'viewer';
      }) => {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(payload.password, salt);
        const now = new Date();
        const record: StoredUser = {
          _id: `usr_${seq++}`,
          name: payload.name.trim(),
          email: payload.email.toLowerCase().trim(),
          password: hashedPassword,
          role: payload.role === 'admin' ? 'admin' : 'viewer',
          createdAt: now,
          updatedAt: now,
        };
        users.push(record);
        return makeDoc(record);
      },
    },
  };
});

vi.mock('../src/models/User', () => ({
  User: mockStore.UserModel,
}));

vi.mock('../src/config/db', () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

let app: import('express').Express;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/centrallog_test';
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_vitest_suite_2026';
  process.env.CORS_ORIGIN = 'http://localhost:5173';

  const serverModule = await import('../src/server');
  app = serverModule.app;
});

beforeEach(() => {
  mockStore.reset();
});

describe('Auth & RBAC Integration API', () => {
  describe('POST /api/v1/auth/register', () => {
    it('validates name, email format, and password length (>= 8)', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Validation failed');
      expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
    });

    it('registers a user with role-safe viewer default and returns a JWT', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Jordan Taylor',
        email: 'jordan@centrallog.local',
        password: 'Password123!',
        role: 'admin',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user).toMatchObject({
        name: 'Jordan Taylor',
        email: 'jordan@centrallog.local',
        role: 'viewer',
      });
      expect(res.body.user.password).toBeUndefined();
    });

    it('rejects duplicate email registration with 409', async () => {
      await request(app).post('/api/v1/auth/register').send({
        name: 'Jordan Taylor',
        email: 'jordan@centrallog.local',
        password: 'Password123!',
      });

      const duplicate = await request(app).post('/api/v1/auth/register').send({
        name: 'Jordan Two',
        email: 'jordan@centrallog.local',
        password: 'Password123!',
      });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/v1/auth/register').send({
        name: 'Viewer User',
        email: 'viewer@centrallog.local',
        password: 'Password123!',
      });
    });

    it('logs in with valid credentials and returns JWT', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'viewer@centrallog.local',
        password: 'Password123!',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user.email).toBe('viewer@centrallog.local');
      expect(res.body.user.password).toBeUndefined();
    });

    it('rejects invalid credentials with 401', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'viewer@centrallog.local',
        password: 'WrongPassword123!',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Invalid email or password');
    });
  });

  describe('GET /api/v1/auth/me & PATCH /api/v1/auth/profile', () => {
    it('rejects unauthenticated requests to /auth/me with 401', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('rejects tampered JWT tokens on /auth/me with 401', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('returns the current user without password hash on /auth/me', async () => {
      const registerRes = await request(app).post('/api/v1/auth/register').send({
        name: 'Session User',
        email: 'session@centrallog.local',
        password: 'Password123!',
      });

      const token = registerRes.body.token as string;
      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.success).toBe(true);
      expect(meRes.body.user).toMatchObject({
        name: 'Session User',
        email: 'session@centrallog.local',
        role: 'viewer',
      });
      expect(meRes.body.user.password).toBeUndefined();
    });

    it('updates profile name and password securely', async () => {
      const registerRes = await request(app).post('/api/v1/auth/register').send({
        name: 'Old Name',
        email: 'profile@centrallog.local',
        password: 'OldPassword123!',
      });
      const token = registerRes.body.token as string;

      const badPatch = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: 'WrongCurrentPassword',
          newPassword: 'NewPassword123!',
        });
      expect(badPatch.status).toBe(400);

      const goodPatch = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Updated Name',
          currentPassword: 'OldPassword123!',
          newPassword: 'NewPassword123!',
        });

      expect(goodPatch.status).toBe(200);
      expect(goodPatch.body.user.name).toBe('Updated Name');

      const loginNew = await request(app).post('/api/v1/auth/login').send({
        email: 'profile@centrallog.local',
        password: 'NewPassword123!',
      });
      expect(loginNew.status).toBe(200);
    });

    it('uploads, validates, persists, and removes user profile picture', async () => {
      const registerRes = await request(app).post('/api/v1/auth/register').send({
        name: 'Avatar User',
        email: 'avatar@centrallog.local',
        password: 'Password123!',
      });
      const token = registerRes.body.token as string;
      const validPng =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

      const badRes = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ avatarUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' });
      expect(badRes.status).toBe(400);

      const uploadRes = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ avatarUrl: validPng });
      expect(uploadRes.status).toBe(200);
      expect(uploadRes.body.user.avatarUrl).toBe(validPng);

      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.avatarUrl).toBe(validPng);

      const removeRes = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ avatarUrl: null });
      expect(removeRes.status).toBe(200);
      expect(removeRes.body.user.avatarUrl).toBeNull();
    });
  });

  describe('RBAC Authorization (GET /api/v1/auth/users)', () => {
    it('rejects viewer role with 403 Forbidden', async () => {
      const registerRes = await request(app).post('/api/v1/auth/register').send({
        name: 'Regular Viewer',
        email: 'viewer2@centrallog.local',
        password: 'Password123!',
      });
      const viewerToken = registerRes.body.token as string;

      const res = await request(app)
        .get('/api/v1/auth/users')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('allows admin role to access admin-only endpoint', async () => {
      await mockStore.seedAdmin(
        'DevOps Lead',
        'admin@centrallog.local',
        'password123'
      );

      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'admin@centrallog.local',
        password: 'password123',
      });
      const adminToken = loginRes.body.token as string;

      const res = await request(app)
        .get('/api/v1/auth/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.users)).toBe(true);
      expect(res.body.users[0].email).toBe('admin@centrallog.local');
      expect(res.body.users[0].password).toBeUndefined();
    });
  });

  describe('404 Handling', () => {
    it('returns standardized JSON 404 for unknown routes', async () => {
      const res = await request(app).get('/api/v1/unknown-endpoint');
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Route not found');
    });
  });
});

