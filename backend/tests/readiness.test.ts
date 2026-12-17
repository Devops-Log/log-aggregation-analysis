import { beforeEach, describe, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => ({
  state: 1,
  ping: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('mongoose', () => ({
  default: {
    connection: {
      get readyState() { return mock.state; },
      db: { admin: () => ({ ping: mock.ping }) },
    },
  },
}));

import { databaseReady } from '../src/config/readiness';

describe('database readiness', () => {
  beforeEach(() => {
    mock.state = 1;
    mock.ping.mockReset();
  });

  it('rejects a disconnected database without a ping', async () => {
    mock.state = 0;
    expect(await databaseReady()).toBe(false);
    expect(mock.ping).not.toHaveBeenCalled();
  });

  it('requires a successful database ping', async () => {
    mock.ping.mockResolvedValueOnce({ ok: 1 });
    expect(await databaseReady()).toBe(true);
    mock.ping.mockRejectedValueOnce(new Error('unavailable'));
    expect(await databaseReady()).toBe(false);
  });

  it('times out and does not queue repeated pings while one is stuck', async () => {
    vi.useFakeTimers();
    let finish!: (value: unknown) => void;
    mock.ping.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const first = databaseReady();
    const second = databaseReady();
    await Promise.resolve();
    expect(mock.ping).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await first).toBe(false);
    expect(await second).toBe(false);
    expect(await databaseReady()).toBe(false);
    expect(mock.ping).toHaveBeenCalledTimes(1);
    finish({ ok: 1 });
    await Promise.resolve();
    vi.useRealTimers();
  });
});
