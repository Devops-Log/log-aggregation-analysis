import { Router } from 'express';
import {
  getApplicationsAnalytics,
  getRecentActivityLogs,
  getSummary,
  getTimeseries,
} from '../controllers/analyticsController';
import { protect } from '../middleware/auth';

const router = Router();

router.use(protect);

router.get('/summary', getSummary);
router.get('/timeseries', getTimeseries);
router.get('/applications', getApplicationsAnalytics);
router.get('/recent-activity', getRecentActivityLogs);

export default router;
