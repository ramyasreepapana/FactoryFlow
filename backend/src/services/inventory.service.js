import { d, round2, round4, toNumber } from '../utils/decimal.js';
import { BadRequestError } from '../utils/errors.js';
import { nextDocumentNumber } from '../utils/financialYear.js';

/**
 * Locks and retrieves (or initializes) an InventoryBalance row inside a transaction.
 */
export async function lockInventoryBalance(tx, { itemCategory, materialId = null, productId = null, baseUnit }) {
  if (materialId) {
    await tx.$executeRaw`
      INSERT INTO "InventoryBalance" ("itemCategory", "materialId", "baseUnit", "physicalQty", "reservedQty", "avgValuationRate", "lastReconciledAt", "updatedAt")
      VALUES (${itemCategory}::"ItemCategory", ${materialId}, ${baseUnit}, 0, 0, 0, NOW(), NOW())
      ON CONFLICT ("materialId") DO NOTHING
    `;
    const rows = await tx.$queryRaw`
      SELECT * FROM "InventoryBalance" WHERE "materialId" = ${materialId} FOR UPDATE
    `;
    return rows[0];
  }

  if (productId) {
    await tx.$executeRaw`
      INSERT INTO "InventoryBalance" ("itemCategory", "productId", "baseUnit", "physicalQty", "reservedQty", "avgValuationRate", "lastReconciledAt", "updatedAt")
      VALUES (${itemCategory}::"ItemCategory", ${productId}, ${baseUnit}, 0, 0, 0, NOW(), NOW())
      ON CONFLICT ("productId") DO NOTHING
    `;
    const rows = await tx.$queryRaw`
      SELECT * FROM "InventoryBalance" WHERE "productId" = ${productId} FOR UPDATE
    `;
    return rows[0];
  }

  throw new BadRequestError('Either materialId or productId is required for inventory ledger');
}

/**
 * Appends an immutable StockMovement and updates the locked InventoryBalance cache atomically.
 */
export async function recordStockMovement(
  tx,
  {
    itemCategory,
    materialId = null,
    productId = null,
    batchId = null,
    movementType,
    direction,
    quantity,
    baseUnit,
    unitRate = 0,
    transactionDate = new Date(),
    sourceDocType,
    sourceDocId,
    sourceDocRef,
    description = null,
    performedById,
    newAvgValuationRate = null,
  }
) {
  const qty = d(quantity);
  if (qty.lte(0)) {
    throw new BadRequestError('Stock movement quantity must be greater than zero');
  }

  const balance = await lockInventoryBalance(tx, { itemCategory, materialId, productId, baseUnit });
  const currentPhysical = d(balance.physicalQty);
  const effectiveRate = round4(unitRate || balance.avgValuationRate || 0);

  let nextPhysical;
  if (direction === 'IN') {
    nextPhysical = currentPhysical.plus(qty);
  } else if (direction === 'OUT') {
    nextPhysical = currentPhysical.minus(qty);
    if (nextPhysical.lt(0)) {
      throw new BadRequestError(
        `Insufficient stock for ${sourceDocRef || 'operation'}: available ${currentPhysical.toString()} ${baseUnit}, requested ${qty.toString()} ${baseUnit}`
      );
    }
  } else {
    throw new BadRequestError(`Invalid stock movement direction: ${direction}`);
  }

  const movementNumber = await nextDocumentNumber(tx, 'MOV', transactionDate, false);
  const totalValue = round2(qty.mul(effectiveRate));

  const movement = await tx.stockMovement.create({
    data: {
      movementNumber,
      itemCategory,
      materialId,
      productId,
      batchId,
      movementType,
      direction,
      quantity: round4(qty).toNumber(),
      baseUnit,
      unitRate: effectiveRate.toNumber(),
      totalValue: totalValue.toNumber(),
      balanceAfter: round4(nextPhysical).toNumber(),
      transactionDate,
      sourceDocType,
      sourceDocId,
      sourceDocRef,
      description,
      performedById,
    },
  });

  const updatedAvgRate =
    newAvgValuationRate !== null ? round4(newAvgValuationRate).toNumber() : balance.avgValuationRate;

  await tx.inventoryBalance.update({
    where: { id: balance.id },
    data: {
      physicalQty: round4(nextPhysical).toNumber(),
      avgValuationRate: updatedAvgRate,
      lastReconciledAt: new Date(),
    },
  });

  if (materialId && newAvgValuationRate !== null) {
    await tx.material.update({
      where: { id: materialId },
      data: { valuationRate: round4(newAvgValuationRate).toNumber() },
    });
  }

  // Trigger low-stock notification if threshold crossed
  await checkAndNotifyLowStock(tx, { materialId, productId, nextPhysical, baseUnit });

  return { movement, balanceAfter: round4(nextPhysical) };
}

async function checkAndNotifyLowStock(tx, { materialId, productId, nextPhysical, baseUnit }) {
  if (materialId) {
    const mat = await tx.material.findUnique({ where: { id: materialId } });
    if (mat && d(nextPhysical).lte(d(mat.reorderLevel))) {
      await tx.notification.create({
        data: {
          targetRole: 'PRODUCTION',
          type: 'LOW_STOCK',
          title: `Low Stock Alert: ${mat.name}`,
          message: `${mat.name} stock is ${toNumber(nextPhysical)} ${baseUnit} (reorder level: ${mat.reorderLevel} ${baseUnit}).`,
          entityType: 'Material',
          entityId: String(mat.id),
        },
      });
    }
  } else if (productId) {
    const prod = await tx.product.findUnique({ where: { id: productId } });
    if (prod && d(nextPhysical).lte(d(prod.reorderLevel))) {
      await tx.notification.create({
        data: {
          targetRole: 'ADMIN',
          type: 'LOW_STOCK',
          title: `Low Finished Goods Alert: ${prod.name}`,
          message: `${prod.name} stock is ${toNumber(nextPhysical)} ${baseUnit} (reorder level: ${prod.reorderLevel} ${baseUnit}).`,
          entityType: 'Product',
          entityId: String(prod.id),
        },
      });
    }
  }
}

export async function reserveFinishedGoods(tx, productId, quantity, baseUnit = 'packet') {
  const qty = d(quantity);
  if (qty.lte(0)) return;
  const balance = await lockInventoryBalance(tx, {
    itemCategory: 'FINISHED_GOOD',
    productId,
    baseUnit,
  });
  const available = d(balance.physicalQty).minus(d(balance.reservedQty));
  if (available.lt(qty)) {
    throw new BadRequestError(
      `Insufficient available-to-promise stock: available ${available.toString()} ${baseUnit}, requested ${qty.toString()} ${baseUnit}`
    );
  }
  await tx.inventoryBalance.update({
    where: { id: balance.id },
    data: {
      reservedQty: round4(d(balance.reservedQty).plus(qty)).toNumber(),
    },
  });
}

export async function releaseReservedFinishedGoods(tx, productId, quantity, baseUnit = 'packet') {
  const qty = d(quantity);
  if (qty.lte(0)) return;
  const balance = await lockInventoryBalance(tx, {
    itemCategory: 'FINISHED_GOOD',
    productId,
    baseUnit,
  });
  const nextReserved = d(balance.reservedQty).minus(qty);
  await tx.inventoryBalance.update({
    where: { id: balance.id },
    data: {
      reservedQty: round4(nextReserved.lt(0) ? 0 : nextReserved).toNumber(),
    },
  });
}

/**
 * Reconciles every InventoryBalance row against the StockMovement ledger.
 */
export async function reconcileBalancesFromLedger(tx, repair = false) {
  const movements = await tx.stockMovement.findMany({
    orderBy: [{ transactionDate: 'asc' }, { id: 'asc' }],
  });

  const ledgerMap = new Map();
  for (const m of movements) {
    const key = m.materialId ? `MAT:${m.materialId}` : `PRD:${m.productId}`;
    const prev = ledgerMap.get(key) || d(0);
    const delta = m.direction === 'IN' ? d(m.quantity) : d(m.quantity).neg();
    ledgerMap.set(key, prev.plus(delta));
  }

  const balances = await tx.inventoryBalance.findMany({
    include: { material: true, product: true },
  });

  const report = [];
  for (const b of balances) {
    const key = b.materialId ? `MAT:${b.materialId}` : `PRD:${b.productId}`;
    const ledgerQty = round4(ledgerMap.get(key) || 0);
    const cachedQty = round4(b.physicalQty);
    const diff = round4(ledgerQty.minus(cachedQty));

    if (!diff.eq(0) && repair) {
      await tx.inventoryBalance.update({
        where: { id: b.id },
        data: { physicalQty: ledgerQty.toNumber(), lastReconciledAt: new Date() },
      });
    }

    report.push({
      balanceId: b.id,
      itemName: b.material?.name || b.product?.name,
      itemCategory: b.itemCategory,
      cachedQty: cachedQty.toNumber(),
      ledgerQty: ledgerQty.toNumber(),
      drift: diff.toNumber(),
      repaired: !diff.eq(0) && repair,
    });
  }

  return report;
}
