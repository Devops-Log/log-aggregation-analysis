import { Router } from 'express';
import {
  createLog,
  getLogById,
  getLogs,
  getMetrics,
  ingestBatchLogs,
  ingestLog,
  seedLogs,
  streamLogs,
} from '../controllers/logController';
import { apiKeyAuth } from '../middleware/apiKeyAuth';
import { protect } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import {
  batchIngestLogSchema,
  ingestLogSchema,
  seedLogsSchema,
} from '../validators/logValidator';

const router = Router();

router.post('/ingest', apiKeyAuth, validate(ingestLogSchema), ingestLog);
router.post(
  '/ingest/batch',
  apiKeyAuth,
  validate(batchIngestLogSchema),
  ingestBatchLogs
);

router.post(
  '/seed',
  protect,
  authorize('admin'),
  validate(seedLogsSchema),
  seedLogs
);
router.get('/metrics', protect, getMetrics);
router.get('/stream', protect, streamLogs);
router.get('/:id', protect, getLogById);
router.post('/', protect, createLog);
router.get('/', protect, getLogs);

export default router;
