import { prisma } from '../config/prisma.js';
import { d, round4, toNumber } from '../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { nextDocumentNumber } from '../utils/financialYear.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import { releaseReservedFinishedGoods, recordStockMovement } from '../services/inventory.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function createDispatch(req, res, next) {
  try {
    const { invoiceId, dispatchDate, shipmentRef, vehicleNumber, notes, clientSubmissionId, items } = req.body;

    if (clientSubmissionId) {
      const existing = await prisma.dispatch.findUnique({
        where: { clientSubmissionId },
        include: { items: { include: { product: true } } },
      });
      if (existing) {
        return sendSuccess(res, existing, 'Dispatch already posted (idempotent replay)', 200);
      }
    }

    const dispatch = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          customer: true,
          order: true,
          items: { include: { product: { include: { inventoryBalance: true } } } },
        },
      });

      if (!invoice) throw new NotFoundError('Invoice not found');
      if (invoice.status === 'CANCELLED') {
        throw new BadRequestError('Cannot dispatch cancelled invoice');
      }

      const txDate = dispatchDate || new Date();
      const dispatchNumber = await nextDocumentNumber(tx, 'DSP', txDate, true);

      // Determine items and quantities to dispatch
      const itemsToDispatch = [];
      if (items && items.length > 0) {
        for (const input of items) {
          const invItem = invoice.items.find((i) => i.id === input.invoiceItemId);
          if (!invItem) throw new NotFoundError(`Invoice item ${input.invoiceItemId} not found`);
          const remaining = d(invItem.quantity).minus(d(invItem.dispatchedQty));
          const reqQty = d(input.quantity);
          if (reqQty.gt(remaining)) {
            throw new BadRequestError(`Cannot dispatch ${reqQty} for ${invItem.productNameSnapshot}: only ${remaining} remaining`);
          }
          itemsToDispatch.push({ invItem, quantity: reqQty, batchId: input.batchId || null });
        }
      } else {
        // Full remaining dispatch
        for (const invItem of invoice.items) {
          const remaining = d(invItem.quantity).minus(d(invItem.dispatchedQty));
          if (remaining.gt(0)) {
            itemsToDispatch.push({ invItem, quantity: remaining, batchId: null });
          }
        }
      }

      if (itemsToDispatch.length === 0) {
        throw new BadRequestError('No items remaining to dispatch on this invoice');
      }

      // Check physical stock availability before dispatching
      for (const dispatchItem of itemsToDispatch) {
        const bal = await tx.inventoryBalance.findUnique({ where: { productId: dispatchItem.invItem.productId } });
        const physical = d(bal?.physicalQty || 0);
        if (physical.lt(dispatchItem.quantity)) {
          throw new BadRequestError(
            `Insufficient physical stock to dispatch ${dispatchItem.invItem.productNameSnapshot}: requested ${dispatchItem.quantity}, physical stock ${physical}`
          );
        }
      }

      const createdDispatch = await tx.dispatch.create({
        data: {
          dispatchNumber,
          invoiceId: invoice.id,
          orderId: invoice.orderId,
          dispatchDate: txDate,
          shipmentRef: shipmentRef || null,
          vehicleNumber: vehicleNumber || null,
          notes: notes || null,
          status: 'POSTED',
          clientSubmissionId: clientSubmissionId || null,
          dispatchedById: req.user.id,
        },
      });

      const now = new Date();

      for (const item of itemsToDispatch) {
        let qtyToFulfill = item.quantity;
        const productId = item.invItem.productId;

        // FEFO: Allocate from available non-expired batches first
        const availableBatches = await tx.inventoryBatch.findMany({
          where: {
            productId,
            remainingQty: { gt: 0 },
            expiryDate: { gte: now },
            isActive: true,
          },
          orderBy: { expiryDate: 'asc' },
        });

        if (availableBatches.length > 0) {
          for (const b of availableBatches) {
            if (qtyToFulfill.lte(0)) break;
            const availableInBatch = d(b.remainingQty);
            const allocate = availableInBatch.gte(qtyToFulfill) ? qtyToFulfill : availableInBatch;

            await tx.inventoryBatch.update({
              where: { id: b.id },
              data: { remainingQty: round4(availableInBatch.minus(allocate)).toNumber() },
            });

            await tx.dispatchItem.create({
              data: {
                dispatchId: createdDispatch.id,
                invoiceItemId: item.invItem.id,
                productId,
                batchId: b.id,
                quantity: allocate.toNumber(),
              },
            });

            qtyToFulfill = qtyToFulfill.minus(allocate);
          }
        }

        // Remaining without specific batch if batch inventory was insufficient
        if (qtyToFulfill.gt(0)) {
          await tx.dispatchItem.create({
            data: {
              dispatchId: createdDispatch.id,
              invoiceItemId: item.invItem.id,
              productId,
              batchId: null,
              quantity: qtyToFulfill.toNumber(),
            },
          });
        }

        // PHYSICAL DEDUCTION: StockMovement OUT on dispatch
        await recordStockMovement(tx, {
          itemCategory: 'FINISHED_GOOD',
          productId,
          movementType: 'SALES_DISPATCH',
          direction: 'OUT',
          quantity: item.quantity,
          baseUnit: 'packet',
          unitRate: item.invItem.unitPrice,
          transactionDate: txDate,
          sourceDocType: 'DISPATCH',
          sourceDocId: createdDispatch.id,
          sourceDocRef: createdDispatch.dispatchNumber,
          description: `Dispatch for ${invoice.invoiceNumber} to ${invoice.customer.name}`,
          performedById: req.user.id,
        });

        // Release reserved stock
        await releaseReservedFinishedGoods(tx, productId, item.quantity, 'packet');

        // Update dispatchedQty on InvoiceItem
        const newDispatched = round4(d(item.invItem.dispatchedQty).plus(item.quantity)).toNumber();
        await tx.invoiceItem.update({
          where: { id: item.invItem.id },
          data: { dispatchedQty: newDispatched },
        });
      }

      // Check if invoice is fully dispatched
      const updatedInvoiceItems = await tx.invoiceItem.findMany({ where: { invoiceId: invoice.id } });
      const allFullyDispatched = updatedInvoiceItems.every((i) => d(i.dispatchedQty).gte(d(i.quantity)));
      const dispatchStatus = allFullyDispatched ? 'DISPATCHED' : 'PARTIAL';

      await tx.invoice.update({
        where: { id: invoice.id },
        data: { dispatchStatus },
      });

      if (allFullyDispatched) {
        await tx.order.update({
          where: { id: invoice.orderId },
          data: { status: 'DISPATCHED' },
        });
      } else {
        await tx.order.update({
          where: { id: invoice.orderId },
          data: { status: 'PARTIALLY_DISPATCHED' },
        });
      }

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'POST_DISPATCH',
        entityType: 'Dispatch',
        entityId: createdDispatch.id,
        referenceNumber: createdDispatch.dispatchNumber,
        newValues: {
          invoiceNumber: invoice.invoiceNumber,
          dispatchStatus,
          items: itemsToDispatch.map((i) => ({
            product: i.invItem.productNameSnapshot,
            quantity: i.quantity.toNumber(),
          })),
        },
        ipAddress: req.ip,
      });

      return tx.dispatch.findUnique({
        where: { id: createdDispatch.id },
        include: {
          invoice: true,
          order: true,
          items: { include: { product: true, batch: true } },
          dispatchedBy: { select: { id: true, name: true } },
        },
      });
    });

    return sendSuccess(res, dispatch, 'Dispatch recorded and finished-goods stock reduced', 201);
  } catch (err) {
    next(err);
  }
}

export async function listDispatches(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { invoiceId, search } = req.query;

    const where = {
      ...(invoiceId ? { invoiceId: Number(invoiceId) } : {}),
      ...(search ? { dispatchNumber: { contains: search, mode: 'insensitive' } } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.dispatch.findMany({
        where,
        include: {
          invoice: { select: { id: true, invoiceNumber: true, customer: { select: { name: true } } } },
          order: { select: { id: true, orderNumber: true } },
          items: { include: { product: true, batch: true } },
          dispatchedBy: { select: { id: true, name: true } },
        },
        orderBy: [{ dispatchDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.dispatch.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}
