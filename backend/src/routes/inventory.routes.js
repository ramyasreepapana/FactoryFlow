import { Router } from 'express';
import {
  createStockAdjustment,
  getInventoryAlerts,
  getStockLedger,
  getStockSummary,
  listBatches,
  reconcileInventory,
} from '../controllers/inventory.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { stockAdjustmentSchema } from '../validators/inventory.validator.js';

const router = Router();
router.use(authenticate);

router.get('/summary', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER', 'SALESMAN'), getStockSummary);
router.get('/ledger', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), getStockLedger);
router.get('/alerts', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), getInventoryAlerts);
router.get('/batches', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), listBatches);
router.post(
  '/adjustments',
  authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'),
  validate(stockAdjustmentSchema),
  createStockAdjustment
);
router.post('/reconcile', authorizeRoles('ADMIN', 'AUDITOR', 'OWNER'), reconcileInventory);

export default router;
