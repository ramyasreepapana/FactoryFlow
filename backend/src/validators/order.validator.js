import { z } from 'zod';

export const createOrderSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  orderDate: z.coerce.date().optional(),
  status: z.enum(['DRAFT', 'SUBMITTED']).default('SUBMITTED'),
  notes: z.string().trim().max(500).optional().nullable(),
  clientSubmissionId: z.string().trim().max(100).optional().nullable(),
  isOfflineSync: z.boolean().default(false),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
      })
    )
    .min(1, 'Order must contain at least one product'),
});

export const syncOrdersSchema = z.object({
  orders: z.array(createOrderSchema).min(1).max(50),
});

export const editOrderSchema = z.object({
  notes: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().positive(),
      })
    )
    .min(1),
});

export const rejectOrderSchema = z.object({
  rejectionReason: z.string().trim().min(3, 'Rejection reason is required').max(400),
});

export const visitSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});
