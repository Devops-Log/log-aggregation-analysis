import { Router } from 'express';
import {
  createLog,
  getLogById,
  getLogs,
  getMetrics,
  ingestBatchLogs,
  ingestLog,
  seedLogs,
} from '../controllers/logController';
import { apiKeyAuth } from '../middleware/apiKeyAuth';
import { protect } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  batchIngestLogSchema,
  ingestLogSchema,
} from '../validators/logValidator';

const router = Router();

router.post('/ingest', apiKeyAuth, validate(ingestLogSchema), ingestLog);
router.post(
  '/ingest/batch',
  apiKeyAuth,
  validate(batchIngestLogSchema),
  ingestBatchLogs
);

router.post('/seed', seedLogs);
router.get('/metrics', getMetrics);
router.get('/:id', getLogById);
router.post('/', protect, createLog);
router.get('/', getLogs);

export default router;
