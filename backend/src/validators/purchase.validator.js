import { z } from 'zod';

export const createPurchaseSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  referenceNumber: z.string().trim().max(80).optional().nullable(),
  purchaseDate: z.coerce.date().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  clientSubmissionId: z.string().trim().max(100).optional().nullable(),
  items: z
    .array(
      z.object({
        materialId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
        unitId: z.coerce.number().int().positive().optional(),
        unitRate: z.coerce.number().positive(),
      })
    )
    .min(1, 'At least one purchase item is required'),
});
