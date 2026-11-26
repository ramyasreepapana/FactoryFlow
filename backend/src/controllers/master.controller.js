import { prisma } from '../config/prisma.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function listUnits(_req, res, next) {
  try {
    const units = await prisma.unit.findMany({ orderBy: { id: 'asc' } });
    return sendSuccess(res, units);
  } catch (err) {
    next(err);
  }
}

export async function listProducts(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { search, category, active } = req.query;

    const where = {
      ...(active !== undefined ? { isActive: active === 'true' } : {}),
      ...(category ? { category } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          inventoryBalance: true,
          boms: { where: { isActive: true }, select: { id: true, bomCode: true, version: true, expectedOutputQty: true } },
        },
        orderBy: { id: 'asc' },
        skip,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({ data: req.body });
      await tx.inventoryBalance.create({
        data: {
          itemCategory: 'FINISHED_GOOD',
          productId: created.id,
          baseUnit: 'packet',
          physicalQty: 0,
          reservedQty: 0,
          avgValuationRate: 0,
        },
      });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_PRODUCT',
        entityType: 'Product',
        entityId: created.id,
        referenceNumber: created.code,
        newValues: created,
        ipAddress: req.ip,
      });
      return created;
    });
    return sendSuccess(res, product, 'Product created', 201);
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Product not found');

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.product.update({ where: { id }, data: req.body });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_PRODUCT',
        entityType: 'Product',
        entityId: id,
        referenceNumber: p.code,
        oldValues: existing,
        newValues: p,
        ipAddress: req.ip,
      });
      return p;
    });
    return sendSuccess(res, updated, 'Product updated');
  } catch (err) {
    next(err);
  }
}

export async function listMaterials(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { search, materialType, active } = req.query;

    const where = {
      ...(active !== undefined ? { isActive: active === 'true' } : {}),
      ...(materialType ? { materialType } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.material.findMany({
        where,
        include: { baseUnit: true, purchaseUnit: true, inventoryBalance: true },
        orderBy: { id: 'asc' },
        skip,
        take: limit,
      }),
      prisma.material.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function createMaterial(req, res, next) {
  try {
    const [baseUnit, purchaseUnit] = await Promise.all([
      prisma.unit.findUnique({ where: { id: req.body.baseUnitId } }),
      prisma.unit.findUnique({ where: { id: req.body.purchaseUnitId } }),
    ]);
    if (!baseUnit || !purchaseUnit) throw new BadRequestError('Invalid unit selected');
    if (baseUnit.category !== purchaseUnit.category) {
      throw new BadRequestError('Base unit and purchase unit must belong to the same measurement category');
    }

    const material = await prisma.$transaction(async (tx) => {
      const created = await tx.material.create({ data: req.body });
      await tx.inventoryBalance.create({
        data: {
          itemCategory: created.materialType,
          materialId: created.id,
          baseUnit: baseUnit.code,
          physicalQty: 0,
          reservedQty: 0,
          avgValuationRate: created.valuationRate,
        },
      });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_MATERIAL',
        entityType: 'Material',
        entityId: created.id,
        referenceNumber: created.code,
        newValues: created,
        ipAddress: req.ip,
      });
      return created;
    });
    return sendSuccess(res, material, 'Material created', 201);
  } catch (err) {
    next(err);
  }
}

export async function updateMaterial(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.material.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Material not found');

    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.material.update({ where: { id }, data: req.body });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_MATERIAL',
        entityType: 'Material',
        entityId: id,
        referenceNumber: m.code,
        oldValues: existing,
        newValues: m,
        ipAddress: req.ip,
      });
      return m;
    });
    return sendSuccess(res, updated, 'Material updated');
  } catch (err) {
    next(err);
  }
}

export async function listCustomers(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { search, customerType, active } = req.query;

    const where = {
      ...(req.user.role === 'SALESMAN' ? { assignedSalesmanId: req.user.id } : {}),
      ...(active !== undefined ? { isActive: active === 'true' } : {}),
      ...(customerType ? { customerType } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        include: { assignedSalesman: { select: { id: true, name: true, code: true } } },
        orderBy: { id: 'asc' },
        skip,
        take: limit,
      }),
      prisma.customer.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req, res, next) {
  try {
    const data = { ...req.body, email: req.body.email || null };
    const created = await prisma.$transaction(async (tx) => {
      const c = await tx.customer.create({ data });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_CUSTOMER',
        entityType: 'Customer',
        entityId: c.id,
        referenceNumber: c.code,
        newValues: c,
        ipAddress: req.ip,
      });
      return c;
    });
    return sendSuccess(res, created, 'Customer created', 201);
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Customer not found');

    const data = { ...req.body, email: req.body.email || null };
    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.customer.update({ where: { id }, data });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_CUSTOMER',
        entityType: 'Customer',
        entityId: id,
        referenceNumber: c.code,
        oldValues: existing,
        newValues: c,
        ipAddress: req.ip,
      });
      return c;
    });
    return sendSuccess(res, updated, 'Customer updated');
  } catch (err) {
    next(err);
  }
}

export async function listSuppliers(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { search, active } = req.query;

    const where = {
      ...(active !== undefined ? { isActive: active === 'true' } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.supplier.findMany({ where, orderBy: { id: 'asc' }, skip, take: limit }),
      prisma.supplier.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function createSupplier(req, res, next) {
  try {
    const data = { ...req.body, email: req.body.email || null };
    const created = await prisma.$transaction(async (tx) => {
      const s = await tx.supplier.create({ data });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_SUPPLIER',
        entityType: 'Supplier',
        entityId: s.id,
        referenceNumber: s.code,
        newValues: s,
        ipAddress: req.ip,
      });
      return s;
    });
    return sendSuccess(res, created, 'Supplier created', 201);
  } catch (err) {
    next(err);
  }
}

export async function updateSupplier(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Supplier not found');

    const data = { ...req.body, email: req.body.email || null };
    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.supplier.update({ where: { id }, data });
      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_SUPPLIER',
        entityType: 'Supplier',
        entityId: id,
        referenceNumber: s.code,
        oldValues: existing,
        newValues: s,
        ipAddress: req.ip,
      });
      return s;
    });
    return sendSuccess(res, updated, 'Supplier updated');
  } catch (err) {
    next(err);
  }
}

export async function listBoms(req, res, next) {
  try {
    const { productId, activeOnly } = req.query;
    const where = {
      ...(productId ? { productId: Number(productId) } : {}),
      ...(activeOnly === 'true' ? { isActive: true } : {}),
    };
    const boms = await prisma.billOfMaterials.findMany({
      where,
      include: {
        product: true,
        items: {
          include: {
            material: { include: { baseUnit: true, inventoryBalance: true } },
            unit: true,
          },
        },
      },
      orderBy: [{ productId: 'asc' }, { version: 'desc' }],
    });
    return sendSuccess(res, boms);
  } catch (err) {
    next(err);
  }
}

export async function createBom(req, res, next) {
  try {
    const { productId, standardBatchSize, expectedOutputQty, effectiveDate, notes, activateNewVersion, items } =
      req.body;

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundError('Product not found');

    // Validate unit compatibility for each BOM item
    for (const item of items) {
      const [mat, unit] = await Promise.all([
        prisma.material.findUnique({ where: { id: item.materialId }, include: { baseUnit: true } }),
        prisma.unit.findUnique({ where: { id: item.unitId } }),
      ]);
      if (!mat) throw new NotFoundError(`Material ${item.materialId} not found`);
      if (!unit) throw new NotFoundError(`Unit ${item.unitId} not found`);
      if (mat.baseUnit.category !== unit.category) {
        throw new BadRequestError(
          `Incompatible unit ${unit.code} for material ${mat.name} (base unit ${mat.baseUnit.code})`
        );
      }
    }

    const bom = await prisma.$transaction(async (tx) => {
      const latest = await tx.billOfMaterials.findFirst({
        where: { productId },
        orderBy: { version: 'desc' },
      });
      const nextVersion = (latest?.version || 0) + 1;

      if (activateNewVersion) {
        await tx.billOfMaterials.updateMany({
          where: { productId, isActive: true },
          data: { isActive: false },
        });
      }

      const bomCode = `BOM-${product.sku}-V${nextVersion}`;
      const created = await tx.billOfMaterials.create({
        data: {
          bomCode,
          productId,
          version: nextVersion,
          standardBatchSize,
          expectedOutputQty,
          effectiveDate: effectiveDate || new Date(),
          notes,
          isActive: activateNewVersion,
          items: {
            create: items.map((i) => ({
              materialId: i.materialId,
              standardQty: i.standardQty,
              unitId: i.unitId,
              notes: i.notes || null,
            })),
          },
        },
        include: {
          product: true,
          items: { include: { material: true, unit: true } },
        },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_BOM_VERSION',
        entityType: 'BillOfMaterials',
        entityId: created.id,
        referenceNumber: created.bomCode,
        newValues: created,
        ipAddress: req.ip,
      });

      return created;
    });

    return sendSuccess(res, bom, 'BOM version created', 201);
  } catch (err) {
    next(err);
  }
}
