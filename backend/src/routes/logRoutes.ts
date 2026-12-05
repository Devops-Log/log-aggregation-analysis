import { RequestHandler, Router } from 'express';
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

const attachQueryToken: RequestHandler = (req, _res, next) => {
  if (
    !req.headers.authorization &&
    typeof req.query.token === 'string' &&
    req.query.token.trim()
  ) {
    req.headers.authorization = `Bearer ${req.query.token.trim()}`;
  }
  next();
};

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
router.get('/metrics', getMetrics);
router.get('/stream', attachQueryToken, protect, streamLogs);
router.get('/:id', getLogById);
router.post('/', protect, createLog);
router.get('/', getLogs);

export default router;
