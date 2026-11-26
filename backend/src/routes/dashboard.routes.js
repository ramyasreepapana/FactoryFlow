import { Router } from 'express';
import {
  getDashboardKpis,
  listNotifications,
  markNotificationRead,
} from '../controllers/dashboard.controller.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/kpis', getDashboardKpis);
router.get('/notifications', listNotifications);
router.patch('/notifications/:id/read', markNotificationRead);

export default router;
