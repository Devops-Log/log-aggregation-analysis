import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env';
import { Application } from '../models/Application';
import { Log, LogLevel } from '../models/Log';
import {
  findLogById,
  ingestBatchLogs as ingestBatchLogsService,
  ingestSingleLog as ingestSingleLogService,
  queryLogs,
} from '../services/logService';
import { sseService } from '../services/sseService';
import { AppError } from '../utils/AppError';
import {
  BatchIngestLogInput,
  IngestLogInput,
  SeedLogsInput,
} from '../validators/logValidator';

const createLogSchema = z.object({
  service: z.string().min(1, 'Service name is required'),
  level: z.enum(['INFO', 'WARN', 'ERROR', 'CRITICAL']),
  message: z.string().min(1, 'Log message is required'),
  metadata: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.string().or(z.date()).optional(),
});

export const ingestLog = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.application) {
      next(new AppError('Application authentication required', 401));
      return;
    }

    const log = await ingestSingleLogService(
      req.application,
      req.body as IngestLogInput
    );

    res.status(201).json({
      success: true,
      log,
    });
  } catch (error) {
    next(error);
  }
};

export const ingestBatchLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.application) {
      next(new AppError('Application authentication required', 401));
      return;
    }

    const { logs } = req.body as BatchIngestLogInput;
    const result = await ingestBatchLogsService(req.application, logs);

    res.status(201).json({
      success: true,
      insertedCount: result.insertedCount,
      logs: result.logs,
    });
  } catch (error) {
    next(error);
  }
};

export const createLog = async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = createLogSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: 'Validation failed', details: parseResult.error.format() });
      return;
    }

    const { service, level, message, metadata, timestamp } = parseResult.data;

    const newLog = await Log.create({
      service,
      level,
      message,
      metadata: metadata || {},
      timestamp: timestamp ? new Date(timestamp) : new Date(),
    });

    sseService.broadcastLog(newLog);

    res.status(201).json(newLog);
  } catch (error: any) {
    console.error('Error creating log:', error);
    res.status(500).json({ error: 'Failed to ingest log entry' });
  }
};

export const getLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await queryLogs({
      search: req.query.search as string | undefined,
      applicationId: req.query.applicationId as string | undefined,
      service: req.query.service as string | undefined,
      level: req.query.level as string | undefined,
      environment: req.query.environment as string | undefined,
      from: req.query.from as string | undefined,
      to: req.query.to as string | undefined,
      sortBy: req.query.sortBy as string | undefined,
      sortOrder: req.query.sortOrder as string | undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });

    res.json({
      success: true,
      logs: result.logs,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getLogById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const log = await findLogById(String(req.params.id));
    res.json({
      success: true,
      log,
    });
  } catch (error) {
    next(error);
  }
};

export const getMetrics = async (req: Request, res: Response): Promise<void> => {
  try {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Filter for last 24h
    const logs24h = await Log.find({ timestamp: { $gte: twentyFourHoursAgo } });
    const totalLogs = logs24h.length;

    const severityCounts: Record<LogLevel, number> = {
      DEBUG: 0,
      INFO: 0,
      WARN: 0,
      ERROR: 0,
      CRITICAL: 0,
    };

    let errorAndCriticalCount = 0;
    let criticalCount = 0;

    logs24h.forEach((log) => {
      if (severityCounts[log.level] !== undefined) {
        severityCounts[log.level]++;
      }
      if (log.level === 'ERROR' || log.level === 'CRITICAL') {
        errorAndCriticalCount++;
      }
      if (log.level === 'CRITICAL') {
        criticalCount++;
      }
    });

    const errorRate = totalLogs > 0 ? parseFloat(((errorAndCriticalCount / totalLogs) * 100).toFixed(1)) : 0;

    // Distinct services
    const services = await Log.distinct('service');

    // Build hourly volume timeseries for last 24 hours
    const hourlyMap: Record<string, { time: string; timestamp: number; DEBUG: number; INFO: number; WARN: number; ERROR: number; CRITICAL: number; total: number }> = {};
    const now = new Date();

    // Initialize 24 slots (one per hour)
    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 60 * 60 * 1000);
      d.setMinutes(0, 0, 0);
      const hourStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      const key = d.toISOString().substring(0, 13); // "YYYY-MM-DDTHH"
      hourlyMap[key] = {
        time: hourStr,
        timestamp: d.getTime(),
        DEBUG: 0,
        INFO: 0,
        WARN: 0,
        ERROR: 0,
        CRITICAL: 0,
        total: 0,
      };
    }

    logs24h.forEach((log) => {
      const d = new Date(log.timestamp);
      d.setMinutes(0, 0, 0);
      const key = d.toISOString().substring(0, 13);
      if (hourlyMap[key]) {
        hourlyMap[key][log.level]++;
        hourlyMap[key].total++;
      }
    });

    const timeseries = Object.values(hourlyMap).sort((a, b) => a.timestamp - b.timestamp);

    res.json({
      totalLogs,
      errorRate,
      criticalEvents: criticalCount,
      activeServicesCount: services.length,
      services,
      severityCounts,
      timeseries,
    });
  } catch (error: any) {
    console.error('Error fetching metrics:', error);
    res.status(500).json({ error: 'Failed to calculate log metrics' });
  }
};

export const seedLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (env.NODE_ENV === 'production') {
      next(
        new AppError(
          'Sample log generation is disabled in production environment',
          403
        )
      );
      return;
    }

    const { applicationId, count = 30 } = (req.body || {}) as SeedLogsInput;

    let targetApp: {
      id: mongoose.Types.ObjectId;
      name: string;
      environment: string;
    } | null = null;

    if (applicationId) {
      if (!mongoose.Types.ObjectId.isValid(applicationId)) {
        next(new AppError('Invalid applicationId format', 400));
        return;
      }

      const appDoc = await Application.findById(applicationId);
      if (!appDoc) {
        next(new AppError('Target application not found', 404));
        return;
      }

      targetApp = {
        id: appDoc._id,
        name: appDoc.name,
        environment: appDoc.environment,
      };
    }

    const templates: Array<{
      service: string;
      level: LogLevel;
      message: string;
      metadata: Record<string, unknown>;
    }> = [
      {
        service: 'api-gateway',
        level: 'DEBUG',
        message: 'Resolved upstream route /api/v1/orders in 1.4ms',
        metadata: { route: '/api/v1/orders', cacheHit: true, workerId: 3 },
      },
      {
        service: 'api-gateway',
        level: 'INFO',
        message: 'HTTP GET /api/v1/users returned 200 OK in 14ms',
        metadata: { clientIp: '192.168.1.45', responseTimeMs: 14, httpStatus: 200 },
      },
      {
        service: 'api-gateway',
        level: 'WARN',
        message: 'Rate limit threshold reached (80%) for IP 203.0.113.195',
        metadata: { clientIp: '203.0.113.195', currentRate: 85, maxRate: 100 },
      },
      {
        service: 'api-gateway',
        level: 'ERROR',
        message: 'Upstream connection timeout connecting to payment-api',
        metadata: { upstream: 'http://payment-api:8080/charge', timeoutMs: 5000, attempts: 3 },
      },
      {
        service: 'auth-service',
        level: 'DEBUG',
        message: 'JWT signature verified using active rotation key kid_2026_04',
        metadata: { kid: 'kid_2026_04', tokenType: 'Bearer' },
      },
      {
        service: 'auth-service',
        level: 'INFO',
        message: 'JWT Token issued successfully for authenticated session',
        metadata: { role: 'viewer', authProvider: 'local' },
      },
      {
        service: 'auth-service',
        level: 'WARN',
        message: 'Failed login attempt detected from unfamiliar ASN',
        metadata: { clientIp: '198.51.100.42', attemptCount: 3 },
      },
      {
        service: 'auth-service',
        level: 'CRITICAL',
        message: 'Brute force login attack detected! IP 198.51.100.42 temp-banned for 30m',
        metadata: { offendingIp: '198.51.100.42', failedCount: 15, rule: 'BRUTE_FORCE_LOCKOUT' },
      },
      {
        service: 'payment-api',
        level: 'INFO',
        message: 'Stripe webhook received: payment_intent.succeeded (tx_883921)',
        metadata: { stripeId: 'pi_3Mtw2eLkdIW', amount: 14900, currency: 'usd' },
      },
      {
        service: 'payment-api',
        level: 'ERROR',
        message: 'Payment processing failed: CardDeclined (insufficient_funds)',
        metadata: { cardLast4: '4242', declineCode: 'insufficient_funds', amount: 9900 },
      },
      {
        service: 'payment-api',
        level: 'CRITICAL',
        message: 'Payment Gateway API key invalidated or rejected by provider',
        metadata: { provider: 'Stripe', errorCode: 'api_key_expired', priority: 'P1' },
      },
      {
        service: 'worker-queue',
        level: 'INFO',
        message: 'Completed email notification batch task #10492 (250 emails sent)',
        metadata: { jobId: 'job_batch_10492', queue: 'notifications', durationMs: 1240 },
      },
      {
        service: 'worker-queue',
        level: 'WARN',
        message: 'Worker thread pool utilization at 92%',
        metadata: { activeWorkers: 23, totalCapacity: 25, queueDepth: 142 },
      },
      {
        service: 'worker-queue',
        level: 'ERROR',
        message: 'Job #10495 failed after 3 retries: Connection to Redis lost',
        metadata: { jobId: 'job_batch_10495', retries: 3, errorStr: 'ECONNREFUSED 127.0.0.1:6379' },
      },
      {
        service: 'db-cluster',
        level: 'CRITICAL',
        message: 'Primary DB node storage capacity exceeded 90% threshold',
        metadata: { node: 'mongo-pri-01.internal', diskUsedGb: 450, diskTotalGb: 500 },
      },
    ];

    const mockLogs = [];
    const now = Date.now();

    for (let i = 0; i < count; i++) {
      const template = templates[i % templates.length];
      const randomMinutesAgo = Math.floor(Math.random() * (23 * 60 - 5)) + 5;
      const timestamp = new Date(now - randomMinutesAgo * 60 * 1000);
      const traceId = `tr-${Math.random().toString(36).substring(2, 10)}`;

      mockLogs.push({
        ...(targetApp ? { applicationId: targetApp.id } : {}),
        service: targetApp ? targetApp.name : template.service,
        environment: targetApp ? targetApp.environment : 'development',
        level: template.level,
        message: `${template.message} [Seq #${1000 + i}]`,
        traceId,
        metadata: {
          ...template.metadata,
          isSample: true,
          eventSequence: 1000 + i,
          traceId,
        },
        timestamp,
      });
    }

    const inserted = await Log.insertMany(mockLogs);
    sseService.broadcastLogs(inserted as unknown[]);

    res.status(201).json({
      success: true,
      message: targetApp
        ? `Generated ${mockLogs.length} sample logs for ${targetApp.name}`
        : `Generated ${mockLogs.length} sample logs`,
      count: mockLogs.length,
      applicationId: targetApp ? targetApp.id.toString() : null,
    });
  } catch (error) {
    next(error);
  }
};

export const streamLogs = (req: Request, res: Response): void => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const clientId = sseService.addClient(res, {
    applicationId: req.query.applicationId as string | undefined,
    level: req.query.level as string | undefined,
  });

  const cleanup = () => {
    sseService.removeClient(clientId);
  };

  req.on('close', cleanup);
  res.on('close', cleanup);
};
