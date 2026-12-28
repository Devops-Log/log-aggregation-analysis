import express from 'express';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/readiness', () => ({ databaseReady: vi.fn() }));
import { databaseReady } from '../src/config/readiness';
import { createMetrics } from '../src/config/metrics';

const directory = mkdtempSync(join(tmpdir(), 'centrallog-metrics-'));
const token = 'local-test-metrics-token-with-32-characters';
const tokenFile = join(directory, 'metrics-token');
writeFileSync(tokenFile, `${token}\n`);
afterAll(() => rmSync(directory, { recursive: true, force: true }));

function fixture() {
  const metrics = createMetrics(tokenFile)!;
  const app = express();
  app.use(metrics.observe);
  app.get('/metrics', metrics.scrape);
  app.get('/api/v1/logs/:id', (_req, res) => res.sendStatus(200));
  app.get('/api/v1/auth/me', (_req, res) => res.sendStatus(401));
  return { app, registry: metrics.registry };
}

describe('internal Prometheus metrics', () => {
  beforeEach(() => vi.mocked(databaseReady).mockResolvedValue(true));

  it('disables instrumentation without a file and rejects invalid token files', () => {
    expect(createMetrics()).toBeUndefined();
    const invalid = join(directory, 'invalid');
    writeFileSync(invalid, 'short');
    expect(() => createMetrics(invalid)).toThrow('at least 32');
    expect(() => createMetrics(join(directory, 'missing'))).toThrow();
  });

  it('requires the exact bearer credential and never puts it in the response', async () => {
    const { app } = fixture();
    expect((await request(app).get('/metrics')).status).toBe(401);
    expect((await request(app).get('/metrics').set('Authorization', `Bearer ${'x'.repeat(token.length)}`)).status).toBe(401);
    const response = await request(app).get('/metrics').set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).not.toContain(token);
    expect(response.text).toContain('centrallog_mongodb_up 1');
  });

  it('aggregates identifiers and query values into fixed route families', async () => {
    const { app, registry } = fixture();
    await request(app).get('/api/v1/logs/private-user-123?email=person@example.com');
    await request(app).get('/api/v1/logs/another-id');
    await request(app).get('/api/v1/auth/me');
    await request(app).get('/unknown-personal-path');
    const text = await registry.metrics();
    expect(text).toContain('centrallog_http_requests_total{method="GET",route="/api/v1/logs/*",status_class="2xx"} 2');
    expect(text).toContain('route="/api/v1/auth/*",status_class="4xx"');
    expect(text).toContain('route="unmatched",status_class="4xx"');
    expect(text).toContain('centrallog_http_request_duration_seconds_bucket');
    for (const privateValue of ['private-user', 'another-id', 'person@example.com', 'unknown-personal-path']) {
      expect(text).not.toContain(privateValue);
    }
  });

  it('reports database readiness failures without recording scrape requests', async () => {
    vi.mocked(databaseReady).mockResolvedValue(false);
    const { app } = fixture();
    const response = await request(app).get('/metrics').set('Authorization', `Bearer ${token}`);
    expect(response.text).toContain('centrallog_mongodb_up 0');
    expect(response.text).not.toContain('route="/metrics"');
  });
});
