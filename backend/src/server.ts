import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { connectDB } from './config/db';
import { databaseReady } from './config/readiness';
import { createMetrics } from './config/metrics';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { sanitizeRequest } from './middleware/sanitize';
import {
  apiRateLimiter,
  authRateLimiter,
  createCorsOptions,
  ingestRateLimiter,
  securityHeaders,
} from './middleware/security';
import adminRoutes from './routes/adminRoutes';
import alertRoutes from './routes/alertRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import applicationRoutes from './routes/applicationRoutes';
import authRoutes from './routes/authRoutes';
import logRoutes from './routes/logRoutes';
import reportRoutes from './routes/reportRoutes';

export const app = express();

// Trust the single Nginx reverse proxy
app.set('trust proxy', 1);

// Security Headers, CORS & Body Limits
app.disable('x-powered-by');
app.use(securityHeaders);
const metrics = createMetrics(process.env.METRICS_TOKEN_FILE);
if (metrics) {
  app.use(metrics.observe);
  app.get('/metrics', metrics.scrape);
}
app.use(cors(createCorsOptions()));
app.use(express.json({ limit: '1mb' }));
app.use(sanitizeRequest);

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'CentralLog API Server',
    timestamp: new Date().toISOString(),
  });
});

// Database readiness check
app.get('/ready', async (_req, res) => {
  const ready = await databaseReady();

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    database: ready ? 'connected' : 'unavailable',
  });
});

// Tiered Rate Limiting
app.use('/api/v1/auth/login', authRateLimiter);
app.use('/api/v1/auth/register', authRateLimiter);
app.use('/api/v1/logs/ingest', ingestRateLimiter);
app.use('/api/v1', apiRateLimiter);

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/applications', applicationRoutes);
app.use('/api/v1/logs', logRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/alerts', alertRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use('/api/v1/admin', adminRoutes);

// 404 & Centralized Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

// Connect DB & Start Server outside test runner
if (env.NODE_ENV !== 'test') {
  connectDB().then(() => {
    app.listen(env.PORT, () => {
      console.log(`[CentralLog Server] Running on http://localhost:${env.PORT}`);
    });
  });
}

export default app;
