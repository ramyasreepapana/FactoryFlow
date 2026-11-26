import { prisma } from '../config/prisma.js';
import { d, round2, round4 } from '../utils/decimal.js';
import { NotFoundError } from '../utils/errors.js';
import { nextDocumentNumber } from '../utils/financialYear.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import { convertQuantity, convertUnitRate } from '../services/unit.service.js';
import { calculateWeightedAverageRate } from '../services/costing.service.js';
import { lockInventoryBalance, recordStockMovement } from '../services/inventory.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function listPurchases(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { supplierId, startDate, endDate, search } = req.query;

    const where = {
      ...(supplierId ? { supplierId: Number(supplierId) } : {}),
      ...(startDate || endDate
        ? {
            purchaseDate: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { purchaseNumber: { contains: search, mode: 'insensitive' } },
              { referenceNumber: { contains: search, mode: 'insensitive' } },
              { supplier: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.purchase.findMany({
        where,
        include: {
          supplier: true,
          createdBy: { select: { id: true, name: true, code: true } },
          items: { include: { material: true, unit: true } },
        },
        orderBy: [{ purchaseDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.purchase.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function getPurchase(req, res, next) {
  try {
    const purchase = await prisma.purchase.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        supplier: true,
        createdBy: { select: { id: true, name: true, code: true } },
        items: { include: { material: { include: { baseUnit: true } }, unit: true } },
      },
    });
    if (!purchase) throw new NotFoundError('Purchase not found');
    return sendSuccess(res, purchase);
  } catch (err) {
    next(err);
  }
}

export async function createPurchase(req, res, next) {
  try {
    const { supplierId, referenceNumber, purchaseDate, notes, clientSubmissionId, items } = req.body;

    // Idempotency check
    if (clientSubmissionId) {
      const existing = await prisma.purchase.findUnique({
        where: { clientSubmissionId },
        include: { supplier: true, items: { include: { material: true, unit: true } } },
      });
      if (existing) {
        return sendSuccess(res, existing, 'Purchase already posted (idempotent replay)', 200);
      }
    }

    const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) throw new NotFoundError('Supplier not found');

    const createdPurchase = await prisma.$transaction(async (tx) => {
      const txDate = purchaseDate || new Date();
      const purchaseNumber = await nextDocumentNumber(tx, 'PUR', txDate, true);

      let totalAmount = d(0);
      const preparedItems = [];

      for (const item of items) {
        const material = await tx.material.findUnique({
          where: { id: item.materialId },
          include: { baseUnit: true, purchaseUnit: true },
        });
        if (!material) throw new NotFoundError(`Material ${item.materialId} not found`);

        const chosenUnit = item.unitId
          ? await tx.unit.findUnique({ where: { id: item.unitId } })
          : material.purchaseUnit;
        if (!chosenUnit) throw new NotFoundError('Purchase unit not found');

        const baseQuantity = convertQuantity(item.quantity, chosenUnit, material.baseUnit);
        const baseUnitRate = convertUnitRate(item.unitRate, chosenUnit, material.baseUnit);
        const lineTotal = round2(d(item.quantity).mul(item.unitRate));
        totalAmount = totalAmount.plus(lineTotal);

        preparedItems.push({
          material,
          chosenUnit,
          quantity: d(item.quantity),
          unitRate: round4(item.unitRate),
          baseQuantity,
          baseUnitRate,
          lineTotal,
        });
      }

      const purchase = await tx.purchase.create({
        data: {
          purchaseNumber,
          referenceNumber: referenceNumber || null,
          supplierId,
          purchaseDate: txDate,
          totalAmount: round2(totalAmount).toNumber(),
          status: 'POSTED',
          notes: notes || null,
          clientSubmissionId: clientSubmissionId || null,
          createdById: req.user.id,
          items: {
            create: preparedItems.map((p) => ({
              materialId: p.material.id,
              quantity: p.quantity.toNumber(),
              unitId: p.chosenUnit.id,
              baseQuantity: p.baseQuantity.toNumber(),
              unitRate: p.unitRate.toNumber(),
              baseUnitRate: p.baseUnitRate.toNumber(),
              lineTotal: p.lineTotal.toNumber(),
            })),
          },
        },
        include: {
          supplier: true,
          items: { include: { material: true, unit: true } },
        },
      });

      // Update weighted-average valuation & stock ledger per item
      for (const p of preparedItems) {
        const bal = await lockInventoryBalance(tx, {
          itemCategory: p.material.materialType,
          materialId: p.material.id,
          baseUnit: p.material.baseUnit.code,
        });

        const newAvgRate = calculateWeightedAverageRate(
          bal.physicalQty,
          bal.avgValuationRate,
          p.baseQuantity,
          p.baseUnitRate
        );

        await recordStockMovement(tx, {
          itemCategory: p.material.materialType,
          materialId: p.material.id,
          movementType: 'PURCHASE_RECEIPT',
          direction: 'IN',
          quantity: p.baseQuantity,
          baseUnit: p.material.baseUnit.code,
          unitRate: p.baseUnitRate,
          transactionDate: txDate,
          sourceDocType: 'PURCHASE',
          sourceDocId: purchase.id,
          sourceDocRef: purchase.purchaseNumber,
          description: `Purchase from ${supplier.name} (${p.quantity} ${p.chosenUnit.code} @ Rs.${p.unitRate}/${p.chosenUnit.code})`,
          performedById: req.user.id,
          newAvgValuationRate: newAvgRate,
        });
      }

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'POST_PURCHASE',
        entityType: 'Purchase',
        entityId: purchase.id,
        referenceNumber: purchase.purchaseNumber,
        newValues: {
          supplierId,
          totalAmount: purchase.totalAmount,
          items: preparedItems.map((p) => ({
            material: p.material.name,
            baseQty: p.baseQuantity.toNumber(),
            baseUnitRate: p.baseUnitRate.toNumber(),
          })),
        },
        ipAddress: req.ip,
      });

      return purchase;
    });

    return sendSuccess(res, createdPurchase, 'Purchase posted and inventory updated', 201);
  } catch (err) {
    next(err);
  }
}
