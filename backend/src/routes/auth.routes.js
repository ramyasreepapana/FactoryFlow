import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, me, changePassword, listUsers } from '../controllers/auth.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { changePasswordSchema, loginSchema } from '../validators/auth.validator.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many login attempts. Please wait 15 minutes and try again.',
  },
});

router.post('/login', authLimiter, validate(loginSchema), login);
router.get('/me', authenticate, me);
router.post('/change-password', authenticate, validate(changePasswordSchema), changePassword);
router.get('/users', authenticate, authorizeRoles('ADMIN', 'OWNER', 'AUDITOR'), listUsers);

export default router;
