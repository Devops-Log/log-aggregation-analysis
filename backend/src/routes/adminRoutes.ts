import { Router } from 'express';
import {
  deleteAdminUser,
  getAdminAuditLogs,
  getAdminUsers,
  updateRoleSchema,
  updateUserRole,
} from '../controllers/adminController';
import { protect } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { validate } from '../middleware/validate';

const router = Router();

router.use(protect, authorize('admin'));

router.get('/users', getAdminUsers);
router.patch('/users/:id/role', validate(updateRoleSchema), updateUserRole);
router.delete('/users/:id', deleteAdminUser);
router.get('/audit-logs', getAdminAuditLogs);

export default router;
