import { z } from 'zod';

export const stockAdjustmentSchema = z.object({
  itemCategory: z.enum(['RAW_MATERIAL', 'PACKAGING_MATERIAL', 'FINISHED_GOOD']),
  materialId: z.coerce.number().int().positive().optional().nullable(),
  productId: z.coerce.number().int().positive().optional().nullable(),
  movementType: z.enum(['STOCK_ADJUSTMENT', 'SUPPLIER_RETURN', 'REVERSAL']).default('STOCK_ADJUSTMENT'),
  direction: z.enum(['IN', 'OUT']),
  quantity: z.coerce.number().positive(),
  reason: z.string().trim().min(3).max(400),
  transactionDate: z.coerce.date().optional(),
});
