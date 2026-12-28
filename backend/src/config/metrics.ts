import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { RequestHandler } from 'express';
import { collectDefaultMetrics, Counter, Gauge, Histogram, Registry } from 'prom-client';
import { databaseReady } from './readiness';

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const API_FAMILIES = new Set(['auth', 'applications', 'logs', 'analytics', 'alerts', 'reports', 'admin']);

function routeLabel(path: string): string {
  if (path === '/health' || path === '/ready') return path;
  const family = path.split('/')[3];
  if (path.startsWith('/api/v1/') && API_FAMILIES.has(family)) {
    return `/api/v1/${family}/*`;
  }
  return 'unmatched';
}

export function createMetrics(tokenFile?: string) {
  if (!tokenFile) return undefined;

  // Read once at startup. Invalid configuration fails closed before listening.
  const token = readFileSync(tokenFile, 'utf8').trim();
  if (token.length < 32 || /\s/.test(token)) {
    throw new Error('Metrics token file must contain a token of at least 32 characters without whitespace');
  }
  const expected = Buffer.from(`Bearer ${token}`);
  const registry = new Registry();
  collectDefaultMetrics({ register: registry, prefix: 'centrallog_' });

  const requests = new Counter({
    name: 'centrallog_http_requests_total',
    help: 'Completed HTTP requests grouped by bounded route family and status class',
    labelNames: ['method', 'route', 'status_class'],
    registers: [registry],
  });
  const duration = new Histogram({
    name: 'centrallog_http_request_duration_seconds',
    help: 'Completed HTTP request duration in seconds, including streaming lifetime',
    labelNames: ['method', 'route', 'status_class'],
    buckets: [0.005, 0.025, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [registry],
  });
  new Gauge({
    name: 'centrallog_mongodb_up',
    help: 'Whether the application can complete a bounded MongoDB readiness ping',
    registers: [registry],
    async collect() {
      this.set(await databaseReady() ? 1 : 0);
    },
  });

  const observe: RequestHandler = (req, res, next) => {
    if (req.path === '/metrics') return next();
    const started = process.hrtime.bigint();
    res.once('finish', () => {
      const labels = {
        method: METHODS.has(req.method) ? req.method : 'OTHER',
        route: routeLabel(req.path),
        status_class: `${Math.floor(res.statusCode / 100)}xx`,
      };
      requests.inc(labels);
      duration.observe(labels, Number(process.hrtime.bigint() - started) / 1e9);
    });
    next();
  };

  const scrape: RequestHandler = async (req, res, next) => {
    const supplied = Buffer.from(req.get('authorization') ?? '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      res.status(401).set('Cache-Control', 'no-store').end();
      return;
    }
    try {
      res.set('Cache-Control', 'no-store').type(registry.contentType).send(await registry.metrics());
    } catch (error) {
      next(error);
    }
  };

  return { registry, observe, scrape };
}
