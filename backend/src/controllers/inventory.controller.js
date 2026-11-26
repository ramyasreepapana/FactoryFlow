import { prisma } from '../config/prisma.js';
import { d, round2, toNumber } from '../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import { reconcileBalancesFromLedger, recordStockMovement } from '../services/inventory.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function getStockSummary(req, res, next) {
  try {
    const { itemCategory, search, lowStockOnly } = req.query;

    const balances = await prisma.inventoryBalance.findMany({
      where: {
        ...(itemCategory ? { itemCategory } : {}),
      },
      include: {
        material: { include: { baseUnit: true } },
        product: true,
      },
      orderBy: [{ itemCategory: 'asc' }, { id: 'asc' }],
    });

    let rows = balances.map((b) => {
      const isMaterial = Boolean(b.materialId);
      const name = isMaterial ? b.material.name : b.product.name;
      const code = isMaterial ? b.material.code : b.product.code;
      const reorderLevel = toNumber(isMaterial ? b.material.reorderLevel : b.product.reorderLevel);
      const physicalQty = toNumber(b.physicalQty);
      const reservedQty = toNumber(b.reservedQty);
      const availableQty = d(physicalQty).minus(reservedQty).toNumber();
      const avgValuationRate = toNumber(b.avgValuationRate);
      const totalValue = round2(d(physicalQty).mul(avgValuationRate)).toNumber();

      return {
        id: b.id,
        itemCategory: b.itemCategory,
        materialId: b.materialId,
        productId: b.productId,
        code,
        name,
        baseUnit: b.baseUnit,
        physicalQty,
        reservedQty,
        availableQty,
        avgValuationRate,
        totalValue,
        reorderLevel,
        isLowStock: physicalQty <= reorderLevel,
        lastReconciledAt: b.lastReconciledAt,
      };
    });

    if (search) {
      const q = search.toLowerCase();
      rows = rows.filter((r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q));
    }

    if (lowStockOnly === 'true') {
      rows = rows.filter((r) => r.isLowStock);
    }

    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
}

export async function getStockLedger(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { itemCategory, materialId, productId, movementType, startDate, endDate, search } = req.query;

    const where = {
      ...(itemCategory ? { itemCategory } : {}),
      ...(materialId ? { materialId: Number(materialId) } : {}),
      ...(productId ? { productId: Number(productId) } : {}),
      ...(movementType ? { movementType } : {}),
      ...(startDate || endDate
        ? {
            transactionDate: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { movementNumber: { contains: search, mode: 'insensitive' } },
              { sourceDocRef: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          material: { select: { id: true, code: true, name: true } },
          product: { select: { id: true, code: true, name: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true } },
          performedBy: { select: { id: true, name: true, code: true } },
        },
        orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function getInventoryAlerts(_req, res, next) {
  try {
    const nearExpirySetting = await prisma.setting.findUnique({ where: { key: 'near_expiry_days' } });
    const nearExpiryDays = Number(nearExpirySetting?.value || 15);
    const now = new Date();
    const nearThreshold = new Date(now.getTime() + nearExpiryDays * 24 * 60 * 60 * 1000);

    const balances = await prisma.inventoryBalance.findMany({
      include: { material: true, product: true },
    });

    const lowStock = balances
      .filter((b) => {
        const reorder = b.material ? toNumber(b.material.reorderLevel) : toNumber(b.product?.reorderLevel || 0);
        return toNumber(b.physicalQty) <= reorder;
      })
      .map((b) => ({
        itemCategory: b.itemCategory,
        itemId: b.materialId || b.productId,
        name: b.material?.name || b.product?.name,
        code: b.material?.code || b.product?.code,
        physicalQty: toNumber(b.physicalQty),
        reorderLevel: toNumber(b.material?.reorderLevel || b.product?.reorderLevel || 0),
        baseUnit: b.baseUnit,
      }));

    const batches = await prisma.inventoryBatch.findMany({
      where: {
        remainingQty: { gt: 0 },
        expiryDate: { lte: nearThreshold },
      },
      include: { product: true, material: true },
      orderBy: { expiryDate: 'asc' },
    });

    const expiryAlerts = batches.map((batch) => ({
      id: batch.id,
      batchNumber: batch.batchNumber,
      itemName: batch.product?.name || batch.material?.name,
      remainingQty: toNumber(batch.remainingQty),
      expiryDate: batch.expiryDate,
      isExpired: new Date(batch.expiryDate) < now,
    }));

    return sendSuccess(res, { lowStock, expiryAlerts });
  } catch (err) {
    next(err);
  }
}

export async function listBatches(req, res, next) {
  try {
    const { productId, includeDepleted } = req.query;
    const batches = await prisma.inventoryBatch.findMany({
      where: {
        ...(productId ? { productId: Number(productId) } : {}),
        ...(includeDepleted === 'true' ? {} : { remainingQty: { gt: 0 } }),
      },
      include: {
        product: { select: { id: true, code: true, name: true } },
        material: { select: { id: true, code: true, name: true } },
        productionRun: { select: { id: true, runNumber: true } },
      },
      orderBy: { expiryDate: 'asc' },
    });

    const now = new Date();
    const enriched = batches.map((b) => ({
      ...b,
      isExpired: new Date(b.expiryDate) < now,
      daysToExpiry: Math.ceil((new Date(b.expiryDate) - now) / (1000 * 60 * 60 * 24)),
    }));

    return sendSuccess(res, enriched);
  } catch (err) {
    next(err);
  }
}

export async function createStockAdjustment(req, res, next) {
  try {
    const { itemCategory, materialId, productId, movementType, direction, quantity, reason, transactionDate } =
      req.body;

    if (itemCategory === 'FINISHED_GOOD' && !productId) {
      throw new BadRequestError('productId is required for finished goods adjustment');
    }
    if (itemCategory !== 'FINISHED_GOOD' && !materialId) {
      throw new BadRequestError('materialId is required for material adjustment');
    }

    const result = await prisma.$transaction(async (tx) => {
      let baseUnit = 'packet';
      let itemRef = '';
      if (materialId) {
        const mat = await tx.material.findUnique({ where: { id: materialId }, include: { baseUnit: true } });
        if (!mat) throw new NotFoundError('Material not found');
        baseUnit = mat.baseUnit.code;
        itemRef = mat.code;
      } else {
        const prod = await tx.product.findUnique({ where: { id: productId } });
        if (!prod) throw new NotFoundError('Product not found');
        itemRef = prod.code;
      }

      const { movement, balanceAfter } = await recordStockMovement(tx, {
        itemCategory,
        materialId: materialId || null,
        productId: productId || null,
        movementType,
        direction,
        quantity,
        baseUnit,
        transactionDate: transactionDate || new Date(),
        sourceDocType: movementType,
        sourceDocId: materialId || productId,
        sourceDocRef: `ADJ-${itemRef}`,
        description: reason,
        performedById: req.user.id,
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: movementType,
        entityType: materialId ? 'Material' : 'Product',
        entityId: materialId || productId,
        referenceNumber: movement.movementNumber,
        newValues: { direction, quantity, reason, balanceAfter: balanceAfter.toNumber() },
        ipAddress: req.ip,
      });

      return { movement, balanceAfter: balanceAfter.toNumber() };
    });

    return sendSuccess(res, result, 'Stock adjustment recorded', 201);
  } catch (err) {
    next(err);
  }
}

export async function reconcileInventory(req, res, next) {
  try {
    const repair = req.body?.repair === true;
    const report = await prisma.$transaction((tx) => reconcileBalancesFromLedger(tx, repair));
    return sendSuccess(res, report, 'Inventory reconciliation complete');
  } catch (err) {
    next(err);
  }
}
