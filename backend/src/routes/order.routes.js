import { Router } from 'express';
import {
  approveOrder,
  createOrder,
  editOrderBeforeApproval,
  getOrder,
  listOrders,
  listVisits,
  recordVisit,
  rejectOrder,
  syncOfflineOrders,
} from '../controllers/order.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createOrderSchema,
  editOrderSchema,
  rejectOrderSchema,
  syncOrdersSchema,
  visitSchema,
} from '../validators/order.validator.js';

const router = Router();
router.use(authenticate);

router.get('/visits', authorizeRoles('SALESMAN', 'ADMIN', 'OWNER', 'AUDITOR'), listVisits);
router.post('/visits', authorizeRoles('SALESMAN', 'ADMIN'), validate(visitSchema), recordVisit);

router.post('/sync', authorizeRoles('SALESMAN', 'ADMIN', 'OWNER'), validate(syncOrdersSchema), syncOfflineOrders);
router.get('/', listOrders);
router.get('/:id', getOrder);
router.post('/', authorizeRoles('SALESMAN', 'ADMIN', 'OWNER'), validate(createOrderSchema), createOrder);
router.put('/:id', authorizeRoles('ADMIN', 'OWNER'), validate(editOrderSchema), editOrderBeforeApproval);
router.post('/:id/approve', authorizeRoles('ADMIN', 'OWNER'), approveOrder);
router.post('/:id/reject', authorizeRoles('ADMIN', 'OWNER'), validate(rejectOrderSchema), rejectOrder);

export default router;
