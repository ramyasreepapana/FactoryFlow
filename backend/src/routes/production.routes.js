import { Router } from 'express';
import {
  addProductionOverheads,
  createProductionRun,
  getProductionPlanning,
  getProductionRun,
  listProductionRuns,
  postProductionRun,
  previewProduction,
  reverseProductionRun,
} from '../controllers/production.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  addOverheadsSchema,
  createProductionRunSchema,
  postProductionRunSchema,
  previewProductionSchema,
} from '../validators/production.validator.js';

const router = Router();
router.use(authenticate);

router.get('/planning', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER', 'AUDITOR'), getProductionPlanning);
router.post('/runs/preview', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(previewProductionSchema), previewProduction);
router.get('/runs', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), listProductionRuns);
router.get('/runs/:id', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), getProductionRun);
router.post('/runs', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(createProductionRunSchema), createProductionRun);
router.post('/runs/:id/post', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(postProductionRunSchema), postProductionRun);
router.post('/runs/:id/overheads', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(addOverheadsSchema), addProductionOverheads);
router.post('/runs/:id/reverse', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), reverseProductionRun);

export default router;
