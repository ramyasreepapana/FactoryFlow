import { prisma } from '../config/prisma.js';
import { d, round2, toNumber } from '../utils/decimal.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { nextDocumentNumber } from '../utils/financialYear.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import {
  releaseReservedFinishedGoods,
  reserveFinishedGoods,
} from '../services/inventory.service.js';
import { recordAuditLog } from '../services/audit.service.js';

async function createSingleOrder(payload, user, ipAddress) {
  const { customerId, orderDate, status, notes, clientSubmissionId, isOfflineSync, items } = payload;

  if (clientSubmissionId) {
    const existing = await prisma.order.findUnique({
      where: { clientSubmissionId },
      include: { customer: true, items: { include: { product: true } } },
    });
    if (existing) {
      return { order: existing, duplicate: true };
    }
  }

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer || !customer.isActive) {
    throw new NotFoundError('Customer not found or inactive');
  }

  if (user.role === 'SALESMAN' && customer.assignedSalesmanId !== user.id) {
    throw new ForbiddenError('You can only place orders for customers assigned to you');
  }

  const order = await prisma.$transaction(async (tx) => {
    const txDate = orderDate || new Date();
    const orderNumber = await nextDocumentNumber(tx, 'ORD', txDate, true);

    let subtotal = d(0);
    let estimatedTax = d(0);
    const preparedItems = [];

    for (const item of items) {
      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product || !product.isActive) {
        throw new NotFoundError(`Product ${item.productId} not found or inactive`);
      }
      const qty = d(item.quantity);
      const price = d(product.sellingPrice);
      const gstRate = d(product.gstRate);

      const lineTaxable = round2(qty.mul(price));
      const lineTax = round2(lineTaxable.mul(gstRate).div(100));
      const lineTotal = round2(lineTaxable.plus(lineTax));

      subtotal = subtotal.plus(lineTaxable);
      estimatedTax = estimatedTax.plus(lineTax);

      preparedItems.push({
        productId: product.id,
        quantity: qty.toNumber(),
        originalQty: qty.toNumber(),
        unitPrice: price.toNumber(),
        originalUnitPrice: price.toNumber(),
        gstRate: gstRate.toNumber(),
        lineTaxable: lineTaxable.toNumber(),
        lineTax: lineTax.toNumber(),
        lineTotal: lineTotal.toNumber(),
      });
    }

    const totalAmount = round2(subtotal.plus(estimatedTax)).toNumber();

    const created = await tx.order.create({
      data: {
        orderNumber,
        customerId,
        salesmanId: user.id,
        orderDate: txDate,
        status,
        subtotalAmount: round2(subtotal).toNumber(),
        estimatedTaxAmount: round2(estimatedTax).toNumber(),
        totalAmount,
        notes: notes || null,
        clientSubmissionId: clientSubmissionId || null,
        isOfflineSync: Boolean(isOfflineSync),
        items: { create: preparedItems },
      },
      include: {
        customer: true,
        salesman: { select: { id: true, name: true, code: true } },
        items: { include: { product: true } },
      },
    });

    await tx.notification.create({
      data: {
        targetRole: 'ADMIN',
        type: 'ORDER_ALERT',
        title: `New Order ${orderNumber}`,
        message: `${user.name} placed order for ${customer.name} (Rs.${totalAmount}).`,
        entityType: 'Order',
        entityId: String(created.id),
      },
    });

    await recordAuditLog(tx, {
      userId: user.id,
      userRole: user.role,
      action: isOfflineSync ? 'SYNC_OFFLINE_ORDER' : 'CREATE_ORDER',
      entityType: 'Order',
      entityId: created.id,
      referenceNumber: created.orderNumber,
      newValues: { customerId, totalAmount, items: preparedItems },
      ipAddress,
    });

    return created;
  });

  return { order, duplicate: false };
}

export async function createOrder(req, res, next) {
  try {
    const { order, duplicate } = await createSingleOrder(req.body, req.user, req.ip);
    return sendSuccess(
      res,
      order,
      duplicate ? 'Order already submitted (idempotent replay)' : 'Order submitted successfully',
      duplicate ? 200 : 201
    );
  } catch (err) {
    next(err);
  }
}

export async function syncOfflineOrders(req, res, next) {
  try {
    const synced = [];
    const duplicates = [];
    const failed = [];

    for (const ord of req.body.orders) {
      try {
        const result = await createSingleOrder({ ...ord, isOfflineSync: true }, req.user, req.ip);
        if (result.duplicate) duplicates.push(result.order);
        else synced.push(result.order);
      } catch (err) {
        failed.push({
          clientSubmissionId: ord.clientSubmissionId,
          error: err.message,
        });
      }
    }

    return sendSuccess(res, { synced, duplicates, failed }, 'Offline order sync processed');
  } catch (err) {
    next(err);
  }
}

export async function listOrders(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { status, customerId, salesmanId, startDate, endDate, search } = req.query;

    const where = {
      ...(req.user.role === 'SALESMAN' ? { salesmanId: req.user.id } : {}),
      ...(status ? { status } : {}),
      ...(customerId ? { customerId: Number(customerId) } : {}),
      ...(salesmanId && req.user.role !== 'SALESMAN' ? { salesmanId: Number(salesmanId) } : {}),
      ...(startDate || endDate
        ? {
            orderDate: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: 'insensitive' } },
              { customer: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          customer: true,
          salesman: { select: { id: true, name: true, code: true } },
          items: { include: { product: { include: { inventoryBalance: true } } } },
          invoice: { select: { id: true, invoiceNumber: true, status: true, dispatchStatus: true } },
        },
        orderBy: [{ orderDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    // Enrich items with stock availability summary
    const enriched = items.map((ord) => {
      const stockChecks = ord.items.map((it) => {
        const physical = toNumber(it.product.inventoryBalance?.physicalQty || 0);
        const reserved = toNumber(it.product.inventoryBalance?.reservedQty || 0);
        const available = d(physical).minus(reserved).toNumber();
        const requested = toNumber(it.quantity);
        const shortage = Math.max(0, d(requested).minus(available).toNumber());
        return {
          productId: it.productId,
          productName: it.product.name,
          requestedQty: requested,
          physicalQty: physical,
          reservedQty: reserved,
          availableQty: available,
          shortageQty: shortage,
          isSufficient: available >= requested,
        };
      });
      return {
        ...ord,
        hasStockShortage: stockChecks.some((s) => !s.isSufficient),
        stockChecks,
      };
    });

    return sendPaginated(res, { items: enriched, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function getOrder(req, res, next) {
  try {
    const id = Number(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        salesman: { select: { id: true, name: true, code: true, phone: true } },
        approvedBy: { select: { id: true, name: true } },
        items: { include: { product: { include: { inventoryBalance: true } } } },
        invoice: true,
        dispatches: true,
      },
    });
    if (!order) throw new NotFoundError('Order not found');
    if (req.user.role === 'SALESMAN' && order.salesmanId !== req.user.id) {
      throw new ForbiddenError('You can only view your own orders');
    }

    const stockChecks = order.items.map((it) => {
      const physical = toNumber(it.product.inventoryBalance?.physicalQty || 0);
      const reserved = toNumber(it.product.inventoryBalance?.reservedQty || 0);
      const available = d(physical).minus(reserved).toNumber();
      const requested = toNumber(it.quantity);
      return {
        productId: it.productId,
        productName: it.product.name,
        requestedQty: requested,
        physicalQty: physical,
        reservedQty: reserved,
        availableQty: available,
        shortageQty: Math.max(0, d(requested).minus(available).toNumber()),
        isSufficient: available >= requested,
      };
    });

    return sendSuccess(res, {
      ...order,
      hasStockShortage: stockChecks.some((s) => !s.isSufficient),
      stockChecks,
    });
  } catch (err) {
    next(err);
  }
}

export async function editOrderBeforeApproval(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { notes, items } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { items: true },
      });
      if (!order) throw new NotFoundError('Order not found');
      if (!['SUBMITTED', 'UNDER_REVIEW', 'DRAFT'].includes(order.status)) {
        throw new BadRequestError(`Order in status ${order.status} cannot be edited`);
      }

      const oldSnapshot = order.items;
      let subtotal = d(0);
      let estimatedTax = d(0);

      for (const incoming of items) {
        const existingItem = order.items.find((i) => i.productId === incoming.productId);
        const product = await tx.product.findUnique({ where: { id: incoming.productId } });
        if (!product) throw new NotFoundError(`Product ${incoming.productId} not found`);

        const qty = d(incoming.quantity);
        const price = d(incoming.unitPrice);
        const gstRate = d(product.gstRate);
        const lineTaxable = round2(qty.mul(price));
        const lineTax = round2(lineTaxable.mul(gstRate).div(100));
        const lineTotal = round2(lineTaxable.plus(lineTax));

        subtotal = subtotal.plus(lineTaxable);
        estimatedTax = estimatedTax.plus(lineTax);

        if (existingItem) {
          await tx.orderItem.update({
            where: { id: existingItem.id },
            data: {
              quantity: qty.toNumber(),
              unitPrice: price.toNumber(),
              lineTaxable: lineTaxable.toNumber(),
              lineTax: lineTax.toNumber(),
              lineTotal: lineTotal.toNumber(),
            },
          });
        }
      }

      const saved = await tx.order.update({
        where: { id },
        data: {
          status: 'UNDER_REVIEW',
          notes: notes !== undefined ? notes : order.notes,
          subtotalAmount: round2(subtotal).toNumber(),
          estimatedTaxAmount: round2(estimatedTax).toNumber(),
          totalAmount: round2(subtotal.plus(estimatedTax)).toNumber(),
        },
        include: { customer: true, items: { include: { product: true } } },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'MODIFY_ORDER',
        entityType: 'Order',
        entityId: id,
        referenceNumber: order.orderNumber,
        oldValues: oldSnapshot,
        newValues: saved.items,
        ipAddress: req.ip,
      });

      return saved;
    });

    return sendSuccess(res, updated, 'Order updated and logged');
  } catch (err) {
    next(err);
  }
}

export async function approveOrder(req, res, next) {
  try {
    const id = Number(req.params.id);

    const approved = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw`SELECT * FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
      if (!locked.length) throw new NotFoundError('Order not found');

      const order = await tx.order.findUnique({
        where: { id },
        include: {
          customer: true,
          items: { include: { product: { include: { inventoryBalance: true } } } },
        },
      });

      if (!['SUBMITTED', 'UNDER_REVIEW'].includes(order.status)) {
        throw new BadRequestError(`Only SUBMITTED or UNDER_REVIEW orders can be approved (current: ${order.status})`);
      }

      // Check availability across all items first and report detailed shortage if any
      const shortages = [];
      for (const item of order.items) {
        const bal = await tx.inventoryBalance.findUnique({ where: { productId: item.productId } });
        const physical = d(bal?.physicalQty || 0);
        const reserved = d(bal?.reservedQty || 0);
        const available = physical.minus(reserved);
        const requested = d(item.quantity);
        if (available.lt(requested)) {
          shortages.push({
            productId: item.productId,
            productName: item.product.name,
            requestedQty: requested.toNumber(),
            availableQty: available.toNumber(),
            shortageQty: requested.minus(available).toNumber(),
          });
        }
      }

      if (shortages.length > 0) {
        const s = shortages[0];
        throw new BadRequestError(
          `Insufficient stock for ${s.productName}: requested ${s.requestedQty}, available ${s.availableQty}, shortage ${s.shortageQty} packets`,
          { shortages }
        );
      }

      // Reserve stock atomically
      for (const item of order.items) {
        await reserveFinishedGoods(tx, item.productId, item.quantity, 'packet');
      }

      const updated = await tx.order.update({
        where: { id },
        data: {
          status: 'APPROVED',
          approvedById: req.user.id,
          approvedAt: new Date(),
        },
        include: {
          customer: true,
          salesman: { select: { id: true, name: true, code: true } },
          items: { include: { product: true } },
        },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'APPROVE_ORDER',
        entityType: 'Order',
        entityId: id,
        referenceNumber: order.orderNumber,
        oldValues: { status: order.status },
        newValues: { status: 'APPROVED' },
        ipAddress: req.ip,
      });

      return updated;
    });

    return sendSuccess(res, approved, 'Order approved and stock reserved');
  } catch (err) {
    next(err);
  }
}

export async function rejectOrder(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { rejectionReason } = req.body;

    const rejected = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id }, include: { items: true } });
      if (!order) throw new NotFoundError('Order not found');
      if (!['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(order.status)) {
        throw new BadRequestError(`Cannot reject order in status ${order.status}`);
      }

      if (order.status === 'APPROVED') {
        for (const item of order.items) {
          await releaseReservedFinishedGoods(tx, item.productId, item.quantity, 'packet');
        }
      }

      const updated = await tx.order.update({
        where: { id },
        data: {
          status: 'REJECTED',
          rejectionReason,
        },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'REJECT_ORDER',
        entityType: 'Order',
        entityId: id,
        referenceNumber: order.orderNumber,
        oldValues: { status: order.status },
        newValues: { status: 'REJECTED', rejectionReason },
        ipAddress: req.ip,
      });

      return updated;
    });

    return sendSuccess(res, rejected, 'Order rejected');
  } catch (err) {
    next(err);
  }
}

export async function recordVisit(req, res, next) {
  try {
    const { customerId, latitude, longitude, notes } = req.body;
    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundError('Customer not found');
    if (req.user.role === 'SALESMAN' && customer.assignedSalesmanId !== req.user.id) {
      throw new ForbiddenError('Customer not assigned to you');
    }

    const visit = await prisma.salesmanVisit.create({
      data: {
        salesmanId: req.user.id,
        customerId,
        latitude: latitude ?? null,
        longitude: longitude ?? null,
        notes: notes || null,
      },
      include: { customer: true },
    });
    return sendSuccess(res, visit, 'Customer visit logged', 201);
  } catch (err) {
    next(err);
  }
}

export async function listVisits(req, res, next) {
  try {
    const where = req.user.role === 'SALESMAN' ? { salesmanId: req.user.id } : {};
    const visits = await prisma.salesmanVisit.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, code: true } },
        salesman: { select: { id: true, name: true } },
      },
      orderBy: { visitDate: 'desc' },
      take: 50,
    });
    return sendSuccess(res, visits);
  } catch (err) {
    next(err);
  }
}
