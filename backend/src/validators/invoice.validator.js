import { z } from 'zod';

export const createInvoiceSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  dueDate: z.coerce.date().optional(),
  autoDispatch: z.boolean().default(false),
});

export const cancelInvoiceSchema = z.object({
  reason: z.string().trim().min(3).max(400),
  restockReturned: z.boolean().default(false),
});

export const createDispatchSchema = z.object({
  invoiceId: z.coerce.number().int().positive(),
  dispatchDate: z.coerce.date().optional(),
  shipmentRef: z.string().trim().max(100).optional().nullable(),
  vehicleNumber: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  clientSubmissionId: z.string().trim().max(100).optional().nullable(),
  items: z
    .array(
      z.object({
        invoiceItemId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
        batchId: z.coerce.number().int().positive().optional().nullable(),
      })
    )
    .optional(),
});

export const createPaymentSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  invoiceId: z.coerce.number().int().positive(),
  paymentDate: z.coerce.date().optional(),
  amount: z.coerce.number().positive(),
  paymentMethod: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'NEFT_RTGS']),
  transactionRef: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  clientSubmissionId: z.string().trim().max(100).optional().nullable(),
});
