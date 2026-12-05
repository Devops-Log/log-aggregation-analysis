import { Router } from 'express';
import {
  getMe,
  listUsers,
  login,
  register,
  updateProfile,
} from '../controllers/authController';
import { protect } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import {
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validators/authValidator';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.get('/me', protect, getMe);
router.patch('/profile', protect, validate(updateProfileSchema), updateProfile);
router.get('/users', protect, authorize('admin'), listUsers);

export default router;
