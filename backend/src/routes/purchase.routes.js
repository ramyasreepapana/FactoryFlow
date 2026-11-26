import { Router } from 'express';
import { createPurchase, getPurchase, listPurchases } from '../controllers/purchase.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createPurchaseSchema } from '../validators/purchase.validator.js';

const router = Router();
router.use(authenticate);

router.get('/', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), listPurchases);
router.get('/:id', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), getPurchase);
router.post('/', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(createPurchaseSchema), createPurchase);

export default router;
