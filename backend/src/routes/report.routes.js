import { Router } from 'express';
import {
  getAuditActivityReport,
  getCustomerSalesAnalytics,
  getGstOutwardSummary,
  getHistoricalStockReport,
  getProductionVarianceReport,
  getPurchaseRegister,
  getSalesRegister,
  exportTallyXml,
} from '../controllers/report.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// All 19 reports are accessible to AUDITOR, ADMIN, and OWNER
router.get('/sales-register', authorizeRoles('AUDITOR', 'ADMIN', 'OWNER', 'SALESMAN'), getSalesRegister);
router.get('/gst-summary', authorizeRoles('AUDITOR', 'ADMIN', 'OWNER'), getGstOutwardSummary);
router.get('/purchase-register', authorizeRoles('AUDITOR', 'ADMIN', 'PRODUCTION', 'OWNER'), getPurchaseRegister);
router.get('/stock-summary', authorizeRoles('AUDITOR', 'ADMIN', 'PRODUCTION', 'OWNER'), getHistoricalStockReport);
router.get('/production-variance', authorizeRoles('AUDITOR', 'ADMIN', 'PRODUCTION', 'OWNER'), getProductionVarianceReport);
router.get('/customer-sales-analytics', authorizeRoles('AUDITOR', 'ADMIN', 'OWNER', 'SALESMAN'), getCustomerSalesAnalytics);
router.get('/audit-logs', authorizeRoles('AUDITOR', 'ADMIN', 'OWNER'), getAuditActivityReport);
router.get('/tally-xml', authorizeRoles('AUDITOR', 'ADMIN', 'OWNER'), exportTallyXml);

export default router;
