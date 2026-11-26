import { z } from 'zod';

export const previewProductionSchema = z.object({
  productId: z.coerce.number().int().positive(),
  bomId: z.coerce.number().int().positive().optional(),
  batches: z.coerce.number().positive(),
});

export const createProductionRunSchema = z.object({
  productId: z.coerce.number().int().positive(),
  bomId: z.coerce.number().int().positive().optional(),
  batches: z.coerce.number().positive(),
  notes: z.string().trim().max(500).optional().nullable(),
  clientSubmissionId: z.string().trim().max(100).optional().nullable(),
  postImmediately: z.boolean().default(false),
  actualGoodOutputQty: z.coerce.number().min(0).optional(),
  wastageQty: z.coerce.number().min(0).default(0),
  damagedPouchQty: z.coerce.number().min(0).default(0),
  labourCost: z.coerce.number().min(0).default(0),
  electricityCost: z.coerce.number().min(0).default(0),
  gasCost: z.coerce.number().min(0).default(0),
  otherOverheadCost: z.coerce.number().min(0).default(0),
  consumptions: z
    .array(
      z.object({
        materialId: z.coerce.number().int().positive(),
        actualQty: z.coerce.number().min(0),
        damagedQty: z.coerce.number().min(0).default(0),
        unitId: z.coerce.number().int().positive().optional(),
      })
    )
    .optional(),
});

export const postProductionRunSchema = z.object({
  actualGoodOutputQty: z.coerce.number().min(0),
  wastageQty: z.coerce.number().min(0).default(0),
  damagedPouchQty: z.coerce.number().min(0).default(0),
  labourCost: z.coerce.number().min(0).default(0),
  electricityCost: z.coerce.number().min(0).default(0),
  gasCost: z.coerce.number().min(0).default(0),
  otherOverheadCost: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(500).optional().nullable(),
  consumptions: z
    .array(
      z.object({
        materialId: z.coerce.number().int().positive(),
        actualQty: z.coerce.number().min(0),
        damagedQty: z.coerce.number().min(0).default(0),
        unitId: z.coerce.number().int().positive().optional(),
      })
    )
    .min(1),
});

export const addOverheadsSchema = z.object({
  labourCost: z.coerce.number().min(0).default(0),
  electricityCost: z.coerce.number().min(0).default(0),
  gasCost: z.coerce.number().min(0).default(0),
  otherOverheadCost: z.coerce.number().min(0).default(0),
  gasAndPowerCost: z.coerce.number().min(0).optional(), // convenience combined field mapped to gas/power
  notes: z.string().trim().max(300).optional().nullable(),
});
