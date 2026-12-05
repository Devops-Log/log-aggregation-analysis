import { Router } from 'express';
import {
  createApplication,
  deleteApplication,
  getApplicationById,
  listApplications,
  rotateApplicationKey,
  updateApplication,
} from '../controllers/applicationController';
import { protect } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import {
  createApplicationSchema,
  updateApplicationSchema,
} from '../validators/applicationValidator';

const router = Router();

router.use(protect);

router.get('/', authorize('admin', 'viewer'), listApplications);
router.get('/:id', authorize('admin', 'viewer'), getApplicationById);
router.post(
  '/',
  authorize('admin'),
  validate(createApplicationSchema),
  createApplication
);
router.patch(
  '/:id',
  authorize('admin'),
  validate(updateApplicationSchema),
  updateApplication
);
router.post('/:id/rotate-key', authorize('admin'), rotateApplicationKey);
router.delete('/:id', authorize('admin'), deleteApplication);

export default router;
