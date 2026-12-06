import { Router } from 'express';
import {
  acknowledgeAlertEvent,
  createAlertRule,
  deleteAlertRule,
  listAlertEvents,
  listAlertRules,
  resolveAlertEvent,
  toggleAlertRule,
  updateAlertRule,
} from '../controllers/alertController';
import { protect } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import {
  createAlertRuleSchema,
  updateAlertRuleSchema,
} from '../validators/alertValidator';

const router = Router();

router.use(protect);

router.get('/rules', listAlertRules);
router.post(
  '/rules',
  authorize('admin'),
  validate(createAlertRuleSchema),
  createAlertRule
);
router.patch(
  '/rules/:id',
  authorize('admin'),
  validate(updateAlertRuleSchema),
  updateAlertRule
);
router.patch('/rules/:id/toggle', authorize('admin'), toggleAlertRule);
router.delete('/rules/:id', authorize('admin'), deleteAlertRule);

router.get('/events', listAlertEvents);
router.patch('/events/:id/acknowledge', acknowledgeAlertEvent);
router.patch('/events/:id/resolve', resolveAlertEvent);

export default router;
