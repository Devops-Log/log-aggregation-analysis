import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  users: vi.fn(), logs: vi.fn(), create: vi.fn(), insert: vi.fn(),
}));
vi.mock('../src/models/User', () => ({ User: { countDocuments: db.users, create: db.create } }));
vi.mock('../src/models/Log', () => ({ Log: { countDocuments: db.logs, insertMany: db.insert } }));
import { seedDatabase } from '../src/config/seed';

describe('demo seeding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.users.mockResolvedValue(0);
    db.logs.mockResolvedValue(0);
  });

  it('requires explicit development mode', async () => {
    const previous = process.env.NODE_ENV;
    delete process.env.NODE_ENV;
    try {
      await expect(seedDatabase()).rejects.toThrow('explicit development mode');
      expect(db.create).not.toHaveBeenCalled();
      expect(db.insert).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });

  it('refuses production seeding', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(seedDatabase()).rejects.toThrow('explicit development mode');
      expect(db.create).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });

  it('skips existing data without creating duplicate users or logs', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    db.logs.mockResolvedValue(1);
    try {
      await seedDatabase();
      expect(db.create).not.toHaveBeenCalled();
      expect(db.insert).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });
});
