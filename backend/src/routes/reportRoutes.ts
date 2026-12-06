import { Router } from 'express';
import {
  exportReportLogs,
  previewReportExport,
} from '../controllers/reportController';
import { protect } from '../middleware/auth';

const router = Router();

router.use(protect);

router.get('/preview', previewReportExport);
router.get('/export', exportReportLogs);

export default router;
