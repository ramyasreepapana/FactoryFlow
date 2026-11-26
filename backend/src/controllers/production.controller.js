import { prisma } from '../config/prisma.js';
import { d, round2, round4, toNumber } from '../utils/decimal.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { nextDocumentNumber } from '../utils/financialYear.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import { convertQuantity } from '../services/unit.service.js';
import { calculateConsumptionVariance, calculateYieldVariance } from '../services/variance.service.js';
import { calculateProductionCosting } from '../services/costing.service.js';
import { lockInventoryBalance, recordStockMovement } from '../services/inventory.service.js';
import { recordAuditLog } from '../services/audit.service.js';

async function resolveBom(tx, productId, bomId) {
  const bom = bomId
    ? await tx.billOfMaterials.findUnique({
        where: { id: bomId },
        include: {
          product: true,
          items: { include: { material: { include: { baseUnit: true, inventoryBalance: true } }, unit: true } },
        },
      })
    : await tx.billOfMaterials.findFirst({
        where: { productId, isActive: true },
        orderBy: { version: 'desc' },
        include: {
          product: true,
          items: { include: { material: { include: { baseUnit: true, inventoryBalance: true } }, unit: true } },
        },
      });

  if (!bom || bom.productId !== productId) {
    throw new NotFoundError('Active Bill of Materials not found for selected product');
  }
  return bom;
}

export async function previewProduction(req, res, next) {
  try {
    const { productId, bomId, batches } = req.body;
    const bom = await resolveBom(prisma, productId, bomId);
    const scale = d(batches).div(d(bom.standardBatchSize));
    const expectedOutputQty = round2(d(bom.expectedOutputQty).mul(scale)).toNumber();

    const requirements = bom.items.map((item) => {
      const plannedInBomUnit = d(item.standardQty).mul(scale);
      const plannedBaseQty = round4(
        convertQuantity(plannedInBomUnit, item.unit, item.material.baseUnit, bom.product.packetsPerCarton)
      ).toNumber();
      const availableQty = toNumber(item.material.inventoryBalance?.physicalQty || 0);
      const shortageQty = Math.max(0, round4(d(plannedBaseQty).minus(availableQty)).toNumber());

      return {
        materialId: item.materialId,
        materialCode: item.material.code,
        materialName: item.material.name,
        materialType: item.material.materialType,
        baseUnit: item.material.baseUnit.code,
        plannedQty: plannedBaseQty,
        availableQty,
        shortageQty,
        isSufficient: availableQty >= plannedBaseQty,
        avgValuationRate: toNumber(item.material.valuationRate),
      };
    });

    return sendSuccess(res, {
      product: bom.product,
      bom: { id: bom.id, bomCode: bom.bomCode, version: bom.version },
      batches: toNumber(batches),
      expectedOutputQty,
      allMaterialsSufficient: requirements.every((r) => r.isSufficient),
      requirements,
    });
  } catch (err) {
    next(err);
  }
}

export async function listProductionRuns(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { productId, status, flaggedOnly, startDate, endDate } = req.query;

    const where = {
      ...(productId ? { productId: Number(productId) } : {}),
      ...(status ? { status } : {}),
      ...(flaggedOnly === 'true'
        ? { OR: [{ isYieldVarianceFlagged: true }, { hasMaterialVarianceFlagged: true }] }
        : {}),
      ...(startDate || endDate
        ? {
            startedAt: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.productionRun.findMany({
        where,
        include: {
          product: true,
          bom: { select: { id: true, bomCode: true, version: true } },
          consumptions: { include: { material: { include: { baseUnit: true } } } },
          overheads: true,
          createdBy: { select: { id: true, name: true, code: true } },
        },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.productionRun.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function getProductionRun(req, res, next) {
  try {
    const run = await prisma.productionRun.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        product: true,
        bom: { include: { items: { include: { material: { include: { baseUnit: true } }, unit: true } } } },
        consumptions: { include: { material: { include: { baseUnit: true } } } },
        outputs: true,
        overheads: { include: { recordedBy: { select: { id: true, name: true } } } },
        createdBy: { select: { id: true, name: true } },
        postedBy: { select: { id: true, name: true } },
      },
    });
    if (!run) throw new NotFoundError('Production run not found');
    return sendSuccess(res, run);
  } catch (err) {
    next(err);
  }
}

async function executePostRun(tx, runId, payload, user, ipAddress) {
  // Row-level lock on ProductionRun to prevent duplicate posting
  const locked = await tx.$queryRaw`SELECT * FROM "ProductionRun" WHERE "id" = ${runId} FOR UPDATE`;
  if (!locked.length) throw new NotFoundError('Production run not found');
  if (locked[0].status !== 'DRAFT') {
    throw new ConflictError(`Production run is already ${locked[0].status} and cannot be posted again`);
  }

  const run = await tx.productionRun.findUnique({
    where: { id: runId },
    include: {
      product: true,
      consumptions: { include: { material: { include: { baseUnit: true } } } },
    },
  });

  const toleranceSetting = await tx.setting.findUnique({ where: { key: 'variance_tolerance_pct' } });
  const tolerancePct = Number(toleranceSetting?.value || 3);

  const consumptionMap = new Map(payload.consumptions.map((c) => [c.materialId, c]));

  let rawMaterialCost = d(0);
  let packagingCost = d(0);
  let anyMaterialFlagged = false;

  for (const existingCons of run.consumptions) {
    const input = consumptionMap.get(existingCons.materialId);
    const mat = existingCons.material;

    let actualBaseQty = d(existingCons.plannedQty);
    let damagedQty = d(0);

    if (input) {
      let unitObj = mat.baseUnit;
      if (input.unitId && input.unitId !== mat.baseUnitId) {
        unitObj = await tx.unit.findUnique({ where: { id: input.unitId } });
        if (!unitObj) throw new NotFoundError('Consumption unit not found');
      }
      actualBaseQty = round4(
        convertQuantity(input.actualQty, unitObj, mat.baseUnit, run.product.packetsPerCarton)
      );
      damagedQty = round4(d(input.damagedQty || 0));
    }

    // Lock balance to snapshot valuation rate at exact issue time
    const bal = await lockInventoryBalance(tx, {
      itemCategory: mat.materialType,
      materialId: mat.id,
      baseUnit: mat.baseUnit.code,
    });
    const issueRate = round4(bal.avgValuationRate);
    const lineCost = round2(actualBaseQty.mul(issueRate));

    if (actualBaseQty.gt(0)) {
      await recordStockMovement(tx, {
        itemCategory: mat.materialType,
        materialId: mat.id,
        movementType: 'PRODUCTION_CONSUMPTION',
        direction: 'OUT',
        quantity: actualBaseQty,
        baseUnit: mat.baseUnit.code,
        unitRate: issueRate,
        transactionDate: new Date(),
        sourceDocType: 'PRODUCTION_RUN',
        sourceDocId: run.id,
        sourceDocRef: run.runNumber,
        description: `Consumed in ${run.runNumber} (${run.product.name})`,
        performedById: user.id,
      });
    }

    const variance = calculateConsumptionVariance(existingCons.plannedQty, actualBaseQty, tolerancePct);
    if (variance.isFlagged) {
      anyMaterialFlagged = true;
      await tx.notification.create({
        data: {
          targetRole: 'OWNER',
          type: 'VARIANCE_ALERT',
          title: `Material Variance Alert: ${mat.name} (${run.runNumber})`,
          message: `${mat.name} variance ${variance.variancePct > 0 ? '+' : ''}${variance.variancePct}% (Planned: ${variance.plannedQty}, Actual: ${variance.actualQty} ${mat.baseUnit.code}).`,
          entityType: 'ProductionRun',
          entityId: String(run.id),
        },
      });
    }

    if (mat.materialType === 'RAW_MATERIAL') {
      rawMaterialCost = rawMaterialCost.plus(lineCost);
    } else {
      packagingCost = packagingCost.plus(lineCost);
    }

    await tx.productionConsumption.update({
      where: { id: existingCons.id },
      data: {
        actualQty: actualBaseQty.toNumber(),
        damagedQty: damagedQty.toNumber(),
        varianceQty: variance.varianceQty,
        variancePct: variance.variancePct,
        varianceType: variance.varianceType,
        isFlagged: variance.isFlagged,
        unitValuationRate: issueRate.toNumber(),
        totalCost: lineCost.toNumber(),
      },
    });
  }

  // Handle overheads
  const overheadsToCreate = [];
  if (d(payload.labourCost).gt(0)) {
    overheadsToCreate.push({
      productionRunId: run.id,
      category: 'LABOUR',
      description: 'Direct production labour',
      amount: round2(payload.labourCost).toNumber(),
      recordedById: user.id,
    });
  }
  if (d(payload.electricityCost).gt(0)) {
    overheadsToCreate.push({
      productionRunId: run.id,
      category: 'ELECTRICITY',
      description: 'Electricity / power',
      amount: round2(payload.electricityCost).toNumber(),
      recordedById: user.id,
    });
  }
  if (d(payload.gasCost).gt(0)) {
    overheadsToCreate.push({
      productionRunId: run.id,
      category: 'GAS',
      description: 'Cooking gas / fuel',
      amount: round2(payload.gasCost).toNumber(),
      recordedById: user.id,
    });
  }
  if (d(payload.otherOverheadCost).gt(0)) {
    overheadsToCreate.push({
      productionRunId: run.id,
      category: 'OTHER',
      description: 'Other factory overheads',
      amount: round2(payload.otherOverheadCost).toNumber(),
      recordedById: user.id,
    });
  }
  if (overheadsToCreate.length > 0) {
    await tx.productionOverhead.createMany({ data: overheadsToCreate });
  }

  const yieldVariance = calculateYieldVariance(
    run.plannedOutputQty,
    payload.actualGoodOutputQty,
    tolerancePct
  );

  if (yieldVariance.isFlagged) {
    await tx.notification.create({
      data: {
        targetRole: 'OWNER',
        type: 'VARIANCE_ALERT',
        title: `Yield Variance Alert: ${run.product.name} (${run.runNumber})`,
        message: `Yield variance ${yieldVariance.yieldVariancePct > 0 ? '+' : ''}${yieldVariance.yieldVariancePct}% (Expected: ${yieldVariance.plannedOutputQty}, Good output: ${yieldVariance.actualOutputQty}).`,
        entityType: 'ProductionRun',
        entityId: String(run.id),
      },
    });
  }

  const costing = calculateProductionCosting({
    rawMaterialCost,
    packagingCost,
    labourCost: payload.labourCost,
    electricityCost: payload.electricityCost,
    gasCost: payload.gasCost,
    otherOverheadCost: payload.otherOverheadCost,
    actualGoodOutputQty: payload.actualGoodOutputQty,
    sellingPriceExGst: run.product.sellingPrice,
  });

  const mfgDate = new Date();
  const expiryDate = new Date(mfgDate.getTime() + run.product.shelfLifeDays * 24 * 60 * 60 * 1000);
  const batchNumber = `BATCH-${run.runNumber.replace(/[^A-Z0-9-]/gi, '')}`;

  let createdBatch = null;
  if (d(payload.actualGoodOutputQty).gt(0)) {
    createdBatch = await tx.inventoryBatch.create({
      data: {
        batchNumber,
        itemCategory: 'FINISHED_GOOD',
        productId: run.productId,
        productionRunId: run.id,
        mfgDate,
        expiryDate,
        initialQty: payload.actualGoodOutputQty,
        remainingQty: payload.actualGoodOutputQty,
        unitCost: costing.costPerPacket,
        isOpeningStock: false,
        isActive: true,
      },
    });

    await tx.productionOutput.create({
      data: {
        productionRunId: run.id,
        productId: run.productId,
        goodQty: payload.actualGoodOutputQty,
        scrapQty: payload.wastageQty || 0,
        batchNumber,
        mfgDate,
        expiryDate,
      },
    });

    await recordStockMovement(tx, {
      itemCategory: 'FINISHED_GOOD',
      productId: run.productId,
      batchId: createdBatch.id,
      movementType: 'PRODUCTION_OUTPUT',
      direction: 'IN',
      quantity: payload.actualGoodOutputQty,
      baseUnit: 'packet',
      unitRate: costing.costPerPacket,
      transactionDate: mfgDate,
      sourceDocType: 'PRODUCTION_RUN',
      sourceDocId: run.id,
      sourceDocRef: run.runNumber,
      description: `Produced ${payload.actualGoodOutputQty} packets of ${run.product.name} (${batchNumber})`,
      performedById: user.id,
    });
  }

  const updatedRun = await tx.productionRun.update({
    where: { id: run.id },
    data: {
      actualGoodOutputQty: payload.actualGoodOutputQty,
      wastageQty: payload.wastageQty || 0,
      damagedPouchQty: payload.damagedPouchQty || 0,
      yieldVarianceQty: yieldVariance.yieldVarianceQty,
      yieldVariancePct: yieldVariance.yieldVariancePct,
      isYieldVarianceFlagged: yieldVariance.isFlagged,
      hasMaterialVarianceFlagged: anyMaterialFlagged,
      rawMaterialCost: costing.rawMaterialCost,
      packagingCost: costing.packagingCost,
      labourCost: costing.labourCost,
      electricityCost: costing.electricityCost,
      gasCost: costing.gasCost,
      otherOverheadCost: costing.otherOverheadCost,
      totalManufacturingCost: costing.totalManufacturingCost,
      costPerPacket: costing.costPerPacket,
      sellingPriceSnapshot: toNumber(run.product.sellingPrice),
      marginPerPacket: costing.marginPerPacket,
      marginPct: costing.marginPct,
      batchNumber: createdBatch ? batchNumber : null,
      mfgDate,
      expiryDate,
      status: 'POSTED',
      postedAt: new Date(),
      postedById: user.id,
      notes: payload.notes ?? run.notes,
    },
    include: {
      product: true,
      bom: true,
      consumptions: { include: { material: { include: { baseUnit: true } } } },
      outputs: true,
      overheads: true,
    },
  });

  await recordAuditLog(tx, {
    userId: user.id,
    userRole: user.role,
    action: 'POST_PRODUCTION_RUN',
    entityType: 'ProductionRun',
    entityId: run.id,
    referenceNumber: run.runNumber,
    newValues: {
      actualGoodOutputQty: payload.actualGoodOutputQty,
      damagedPouchQty: payload.damagedPouchQty,
      yieldVariancePct: yieldVariance.yieldVariancePct,
      totalManufacturingCost: costing.totalManufacturingCost,
      costPerPacket: costing.costPerPacket,
    },
    ipAddress,
  });

  return updatedRun;
}

export async function createProductionRun(req, res, next) {
  try {
    const {
      productId,
      bomId,
      batches,
      notes,
      clientSubmissionId,
      postImmediately,
      actualGoodOutputQty,
      wastageQty,
      damagedPouchQty,
      labourCost,
      electricityCost,
      gasCost,
      otherOverheadCost,
      consumptions,
    } = req.body;

    if (clientSubmissionId) {
      const existing = await prisma.productionRun.findUnique({
        where: { clientSubmissionId },
        include: { product: true, consumptions: { include: { material: true } } },
      });
      if (existing) {
        return sendSuccess(res, existing, 'Production run already created (idempotent replay)', 200);
      }
    }

    const run = await prisma.$transaction(async (tx) => {
      const bom = await resolveBom(tx, productId, bomId);
      const scale = d(batches).div(d(bom.standardBatchSize));
      const plannedOutputQty = round2(d(bom.expectedOutputQty).mul(scale)).toNumber();
      const runNumber = await nextDocumentNumber(tx, 'PRD', new Date(), true);

      const created = await tx.productionRun.create({
        data: {
          runNumber,
          productId,
          bomId: bom.id,
          batches,
          plannedOutputQty,
          sellingPriceSnapshot: toNumber(bom.product.sellingPrice),
          status: 'DRAFT',
          clientSubmissionId: clientSubmissionId || null,
          notes: notes || null,
          createdById: req.user.id,
          consumptions: {
            create: bom.items.map((item) => {
              const plannedBase = round4(
                convertQuantity(
                  d(item.standardQty).mul(scale),
                  item.unit,
                  item.material.baseUnit,
                  bom.product.packetsPerCarton
                )
              ).toNumber();
              return {
                materialId: item.materialId,
                plannedQty: plannedBase,
                actualQty: plannedBase,
              };
            }),
          },
        },
        include: {
          product: true,
          bom: true,
          consumptions: { include: { material: { include: { baseUnit: true } } } },
        },
      });

      if (postImmediately) {
        if (actualGoodOutputQty === undefined) {
          throw new BadRequestError('actualGoodOutputQty is required when posting immediately');
        }
        return executePostRun(
          tx,
          created.id,
          {
            actualGoodOutputQty,
            wastageQty,
            damagedPouchQty,
            labourCost,
            electricityCost,
            gasCost,
            otherOverheadCost,
            notes,
            consumptions:
              consumptions ||
              created.consumptions.map((c) => ({
                materialId: c.materialId,
                actualQty: toNumber(c.plannedQty),
              })),
          },
          req.user,
          req.ip
        );
      }

      return created;
    });

    return sendSuccess(res, run, postImmediately ? 'Production run posted' : 'Production draft created', 201);
  } catch (err) {
    next(err);
  }
}

export async function postProductionRun(req, res, next) {
  try {
    const runId = Number(req.params.id);
    const updated = await prisma.$transaction((tx) =>
      executePostRun(tx, runId, req.body, req.user, req.ip)
    );
    return sendSuccess(res, updated, 'Production run posted and inventory updated');
  } catch (err) {
    next(err);
  }
}

export async function addProductionOverheads(req, res, next) {
  try {
    const runId = Number(req.params.id);
    const { labourCost, electricityCost, gasCost, otherOverheadCost, gasAndPowerCost, notes } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw`SELECT * FROM "ProductionRun" WHERE "id" = ${runId} FOR UPDATE`;
      if (!locked.length) throw new NotFoundError('Production run not found');

      const run = await tx.productionRun.findUnique({
        where: { id: runId },
        include: { product: true },
      });

      if (run.status === 'REVERSED') {
        throw new BadRequestError('Cannot add overheads to a reversed production run');
      }

      const oldSnapshot = {
        labourCost: toNumber(run.labourCost),
        electricityCost: toNumber(run.electricityCost),
        gasCost: toNumber(run.gasCost),
        otherOverheadCost: toNumber(run.otherOverheadCost),
        totalManufacturingCost: toNumber(run.totalManufacturingCost),
        costPerPacket: toNumber(run.costPerPacket),
      };

      const entries = [];
      if (d(labourCost).gt(0)) {
        entries.push({
          productionRunId: runId,
          category: 'LABOUR',
          description: notes || 'Labour cost',
          amount: round2(labourCost).toNumber(),
          recordedById: req.user.id,
        });
      }
      if (d(electricityCost).gt(0)) {
        entries.push({
          productionRunId: runId,
          category: 'ELECTRICITY',
          description: notes || 'Electricity cost',
          amount: round2(electricityCost).toNumber(),
          recordedById: req.user.id,
        });
      }
      if (d(gasCost).gt(0)) {
        entries.push({
          productionRunId: runId,
          category: 'GAS',
          description: notes || 'Gas cost',
          amount: round2(gasCost).toNumber(),
          recordedById: req.user.id,
        });
      }
      if (d(gasAndPowerCost || 0).gt(0)) {
        entries.push({
          productionRunId: runId,
          category: 'GAS_AND_POWER',
          description: notes || 'Gas and power cost',
          amount: round2(gasAndPowerCost).toNumber(),
          recordedById: req.user.id,
        });
      }
      if (d(otherOverheadCost).gt(0)) {
        entries.push({
          productionRunId: runId,
          category: 'OTHER',
          description: notes || 'Other overhead',
          amount: round2(otherOverheadCost).toNumber(),
          recordedById: req.user.id,
        });
      }

      if (entries.length === 0) {
        throw new BadRequestError('Provide at least one positive overhead cost');
      }

      await tx.productionOverhead.createMany({ data: entries });

      const nextLabour = round2(d(run.labourCost).plus(labourCost)).toNumber();
      const nextElec = round2(d(run.electricityCost).plus(electricityCost)).toNumber();
      const nextGas = round2(d(run.gasCost).plus(gasCost).plus(gasAndPowerCost || 0)).toNumber();
      const nextOther = round2(d(run.otherOverheadCost).plus(otherOverheadCost)).toNumber();

      const costing = calculateProductionCosting({
        rawMaterialCost: run.rawMaterialCost,
        packagingCost: run.packagingCost,
        labourCost: nextLabour,
        electricityCost: nextElec,
        gasCost: nextGas,
        otherOverheadCost: nextOther,
        actualGoodOutputQty: run.actualGoodOutputQty,
        sellingPriceExGst: run.sellingPriceSnapshot || run.product.sellingPrice,
      });

      const saved = await tx.productionRun.update({
        where: { id: runId },
        data: {
          labourCost: costing.labourCost,
          electricityCost: costing.electricityCost,
          gasCost: costing.gasCost,
          otherOverheadCost: costing.otherOverheadCost,
          totalManufacturingCost: costing.totalManufacturingCost,
          costPerPacket: costing.costPerPacket,
          marginPerPacket: costing.marginPerPacket,
          marginPct: costing.marginPct,
        },
        include: {
          product: true,
          bom: true,
          consumptions: { include: { material: { include: { baseUnit: true } } } },
          overheads: true,
        },
      });

      // Update batch unitCost if batch was created
      if (run.batchNumber) {
        await tx.inventoryBatch.updateMany({
          where: { productionRunId: runId },
          data: { unitCost: costing.costPerPacket },
        });
      }

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'ADD_PRODUCTION_OVERHEADS',
        entityType: 'ProductionRun',
        entityId: runId,
        referenceNumber: run.runNumber,
        oldValues: oldSnapshot,
        newValues: {
          labourCost: costing.labourCost,
          electricityCost: costing.electricityCost,
          gasCost: costing.gasCost,
          otherOverheadCost: costing.otherOverheadCost,
          totalManufacturingCost: costing.totalManufacturingCost,
          costPerPacket: costing.costPerPacket,
          marginPerPacket: costing.marginPerPacket,
          marginPct: costing.marginPct,
        },
        ipAddress: req.ip,
      });

      return saved;
    });

    return sendSuccess(res, updated, 'Production overheads added and costing recalculated');
  } catch (err) {
    next(err);
  }
}

export async function reverseProductionRun(req, res, next) {
  try {
    const runId = Number(req.params.id);
    const { reason } = req.body || {};

    const reversed = await prisma.$transaction(async (tx) => {
      const run = await tx.productionRun.findUnique({
        where: { id: runId },
        include: {
          product: true,
          consumptions: { include: { material: { include: { baseUnit: true } } } },
        },
      });
      if (!run) throw new NotFoundError('Production run not found');
      if (run.status !== 'POSTED') {
        throw new BadRequestError('Only POSTED production runs can be reversed');
      }

      // Reverse finished goods output first (rejects if already dispatched!)
      if (d(run.actualGoodOutputQty).gt(0)) {
        await recordStockMovement(tx, {
          itemCategory: 'FINISHED_GOOD',
          productId: run.productId,
          movementType: 'REVERSAL',
          direction: 'OUT',
          quantity: run.actualGoodOutputQty,
          baseUnit: 'packet',
          unitRate: run.costPerPacket,
          sourceDocType: 'PRODUCTION_REVERSAL',
          sourceDocId: run.id,
          sourceDocRef: run.runNumber,
          description: reason || `Reversal of production output for ${run.runNumber}`,
          performedById: req.user.id,
        });

        await tx.inventoryBatch.updateMany({
          where: { productionRunId: run.id },
          data: { remainingQty: 0, isActive: false },
        });
      }

      // Restore consumed materials
      for (const c of run.consumptions) {
        if (d(c.actualQty).gt(0)) {
          await recordStockMovement(tx, {
            itemCategory: c.material.materialType,
            materialId: c.materialId,
            movementType: 'REVERSAL',
            direction: 'IN',
            quantity: c.actualQty,
            baseUnit: c.material.baseUnit.code,
            unitRate: c.unitValuationRate,
            sourceDocType: 'PRODUCTION_REVERSAL',
            sourceDocId: run.id,
            sourceDocRef: run.runNumber,
            description: reason || `Material restored from reversal of ${run.runNumber}`,
            performedById: req.user.id,
          });
        }
      }

      const updated = await tx.productionRun.update({
        where: { id: run.id },
        data: { status: 'REVERSED' },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'REVERSE_PRODUCTION_RUN',
        entityType: 'ProductionRun',
        entityId: run.id,
        referenceNumber: run.runNumber,
        oldValues: { status: 'POSTED' },
        newValues: { status: 'REVERSED', reason: reason || 'Audited reversal' },
        ipAddress: req.ip,
      });

      return updated;
    });

    return sendSuccess(res, reversed, 'Production run reversed safely');
  } catch (err) {
    next(err);
  }
}

/**
 * Stretch Goal: Production planning from pending/unfulfilled orders.
 */
export async function getProductionPlanning(_req, res, next) {
  try {
    const pendingOrders = await prisma.order.findMany({
      where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'INVOICED', 'PARTIALLY_DISPATCHED'] } },
      include: {
        items: { include: { product: true } },
        invoice: { include: { items: true } },
      },
    });

    const demandedByProduct = new Map();
    for (const ord of pendingOrders) {
      for (const item of ord.items) {
        // If invoiced, count only undispached qty
        let remainingNeed = d(item.quantity);
        if (ord.invoice) {
          const invItem = ord.invoice.items.find((ii) => ii.productId === item.productId);
          if (invItem) {
            remainingNeed = d(invItem.quantity).minus(d(invItem.dispatchedQty));
          }
        }
        if (remainingNeed.gt(0)) {
          demandedByProduct.set(
            item.productId,
            (demandedByProduct.get(item.productId) || d(0)).plus(remainingNeed)
          );
        }
      }
    }

    const products = await prisma.product.findMany({
      where: { isActive: true },
      include: {
        inventoryBalance: true,
        boms: {
          where: { isActive: true },
          orderBy: { version: 'desc' },
          take: 1,
          include: {
            items: {
              include: { material: { include: { baseUnit: true, inventoryBalance: true } }, unit: true },
            },
          },
        },
      },
    });

    const plans = products.map((p) => {
      const physicalQty = d(p.inventoryBalance?.physicalQty || 0);
      const pendingDemandQty = demandedByProduct.get(p.id) || d(0);
      const shortfallQty = d(pendingDemandQty).minus(physicalQty);
      const additionalNeeded = shortfallQty.gt(0) ? shortfallQty.toNumber() : 0;
      const activeBom = p.boms[0] || null;
      const batchYield = activeBom ? toNumber(activeBom.expectedOutputQty) : 0;
      const suggestedBatches =
        additionalNeeded > 0 && batchYield > 0 ? Math.ceil(additionalNeeded / batchYield) : 0;

      const requiredMaterials =
        activeBom && suggestedBatches > 0
          ? activeBom.items.map((bi) => {
              const reqQty = round4(
                convertQuantity(
                  d(bi.standardQty).mul(suggestedBatches),
                  bi.unit,
                  bi.material.baseUnit,
                  p.packetsPerCarton
                )
              ).toNumber();
              const available = toNumber(bi.material.inventoryBalance?.physicalQty || 0);
              return {
                materialId: bi.materialId,
                materialName: bi.material.name,
                baseUnit: bi.material.baseUnit.code,
                requiredQty: reqQty,
                availableQty: available,
                shortfallQty: Math.max(0, round4(d(reqQty).minus(available)).toNumber()),
              };
            })
          : [];

      return {
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        physicalStockQty: physicalQty.toNumber(),
        pendingOrderDemandQty: pendingDemandQty.toNumber(),
        additionalRequiredQty: additionalNeeded,
        standardBatchYield: batchYield,
        suggestedBatches,
        bomCode: activeBom?.bomCode || null,
        requiredMaterials,
      };
    });

    return sendSuccess(res, plans);
  } catch (err) {
    next(err);
  }
}
