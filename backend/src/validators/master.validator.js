import { z } from 'zod';

export const productSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  sku: z.string().trim().min(2).max(40),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500).optional().nullable(),
  packSizeValue: z.coerce.number().positive(),
  packSizeUnit: z.string().trim().min(1).max(20),
  packetsPerCarton: z.coerce.number().int().positive().default(20),
  sellingPrice: z.coerce.number().positive(),
  hsnCode: z.string().trim().min(4).max(12),
  gstRate: z.coerce.number().min(0).max(28),
  reorderLevel: z.coerce.number().min(0).default(50),
  shelfLifeDays: z.coerce.number().int().positive().default(90),
  isActive: z.boolean().default(true),
});

export const materialSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  materialType: z.enum(['RAW_MATERIAL', 'PACKAGING_MATERIAL']),
  baseUnitId: z.coerce.number().int().positive(),
  purchaseUnitId: z.coerce.number().int().positive(),
  conversionFactor: z.coerce.number().positive().default(1),
  reorderLevel: z.coerce.number().min(0).default(10),
  valuationRate: z.coerce.number().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const customerSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(150),
  customerType: z.enum(['RETAILER', 'DISTRIBUTOR']),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().min(6).max(20),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  billingAddress: z.string().trim().min(4).max(500),
  shippingAddress: z.string().trim().min(4).max(500),
  state: z.string().trim().min(2).max(80),
  stateCode: z.string().trim().min(1).max(5),
  gstin: z.string().trim().max(20).optional().nullable(),
  creditPeriodDays: z.coerce.number().int().min(0).default(30),
  assignedSalesmanId: z.coerce.number().int().positive().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const supplierSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(150),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().min(6).max(20),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  address: z.string().trim().min(4).max(500),
  state: z.string().trim().min(2).max(80),
  stateCode: z.string().trim().min(1).max(5),
  gstin: z.string().trim().max(20).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const bomSchema = z.object({
  productId: z.coerce.number().int().positive(),
  standardBatchSize: z.coerce.number().positive().default(1),
  expectedOutputQty: z.coerce.number().positive(),
  effectiveDate: z.coerce.date().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  activateNewVersion: z.boolean().default(true),
  items: z
    .array(
      z.object({
        materialId: z.coerce.number().int().positive(),
        standardQty: z.coerce.number().positive(),
        unitId: z.coerce.number().int().positive(),
        notes: z.string().trim().max(200).optional().nullable(),
      })
    )
    .min(1, 'At least one BOM ingredient or packaging item is required'),
});
