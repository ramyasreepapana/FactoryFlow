import { Router } from 'express';
import {
  cancelInvoice,
  createInvoiceFromOrder,
  downloadInvoicePdf,
  getInvoice,
  listInvoices,
} from '../controllers/invoice.controller.js';
import { createDispatch, listDispatches } from '../controllers/dispatch.controller.js';
import {
  getCustomerReceivables,
  listPayments,
  recordPayment,
} from '../controllers/payment.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  cancelInvoiceSchema,
  createDispatchSchema,
  createInvoiceSchema,
  createPaymentSchema,
} from '../validators/invoice.validator.js';

const router = Router();
router.use(authenticate);

// Invoices
router.get('/invoices', authorizeRoles('ADMIN', 'AUDITOR', 'OWNER', 'SALESMAN'), listInvoices);
router.get('/invoices/:id', authorizeRoles('ADMIN', 'AUDITOR', 'OWNER', 'SALESMAN'), getInvoice);
router.get('/invoices/:id/pdf', authorizeRoles('ADMIN', 'AUDITOR', 'OWNER', 'SALESMAN'), downloadInvoicePdf);
router.post('/invoices', authorizeRoles('ADMIN', 'OWNER'), validate(createInvoiceSchema), createInvoiceFromOrder);
router.post('/invoices/:id/cancel', authorizeRoles('ADMIN', 'OWNER'), validate(cancelInvoiceSchema), cancelInvoice);

// Dispatches
router.get('/dispatches', authorizeRoles('ADMIN', 'AUDITOR', 'OWNER'), listDispatches);
router.post('/dispatches', authorizeRoles('ADMIN', 'OWNER'), validate(createDispatchSchema), createDispatch);

// Payments & Receivables
router.get('/payments', authorizeRoles('ADMIN', 'AUDITOR', 'OWNER'), listPayments);
router.post('/payments', authorizeRoles('ADMIN', 'OWNER'), validate(createPaymentSchema), recordPayment);
router.get('/receivables', authorizeRoles('ADMIN', 'AUDITOR', 'OWNER'), getCustomerReceivables);

export default router;
