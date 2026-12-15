import { Router } from 'express';
import { createLog, getLogs, getMetrics, seedLogs } from '../controllers/logController';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

// Destructive: deletes all logs before inserting demo data. Admins only.
router.post('/seed', requireAuth, requireRole('admin'), seedLogs);
router.get('/metrics', getMetrics);
router.post('/', createLog);
router.get('/', getLogs);

export default router;
