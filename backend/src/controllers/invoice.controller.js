import { prisma } from '../config/prisma.js';
import { d, round2, toNumber } from '../utils/decimal.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { getFinancialYear, nextDocumentNumber } from '../utils/financialYear.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import { calculateGstBreakdown } from '../services/gst.service.js';
import { generateInvoicePdf } from '../services/invoicePdf.service.js';
import { recordAuditLog } from '../services/audit.service.js';
import { recordStockMovement } from '../services/inventory.service.js';

export async function createInvoiceFromOrder(req, res, next) {
  try {
    const { orderId, dueDate } = req.body;

    const invoice = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          customer: true,
          items: { include: { product: true } },
          invoice: true,
        },
      });

      if (!order) throw new NotFoundError('Order not found');
      if (order.invoice) {
        throw new ConflictError(`Invoice already generated: ${order.invoice.invoiceNumber}`);
      }
      if (order.status !== 'APPROVED') {
        throw new BadRequestError(`Order must be in APPROVED status to generate invoice (current: ${order.status})`);
      }

      const factoryStateSetting = await tx.setting.findUnique({ where: { key: 'factory_state_code' } });
      const factoryStateNameSetting = await tx.setting.findUnique({ where: { key: 'factory_state' } });
      const factoryStateCode = factoryStateSetting?.value || '33';
      const factoryState = factoryStateNameSetting?.value || 'Tamil Nadu';

      const gstBreakdown = calculateGstBreakdown({
        factoryStateCode,
        customerStateCode: order.customer.stateCode,
        items: order.items.map((i) => ({
          productId: i.productId,
          productNameSnapshot: i.product.name,
          hsnCodeSnapshot: i.product.hsnCode,
          quantity: toNumber(i.quantity),
          unitPrice: toNumber(i.unitPrice),
          gstRate: toNumber(i.gstRate),
        })),
      });

      const invoiceDate = new Date();
      const fy = getFinancialYear(invoiceDate);
      const invoiceNumber = await nextDocumentNumber(tx, 'INV', invoiceDate, true);
      const finalDueDate = dueDate || new Date(invoiceDate.getTime() + order.customer.creditPeriodDays * 24 * 60 * 60 * 1000);

      // Mock e-Invoice JSON structure (Stretch Goal)
      const eInvoiceMockJson = {
        Version: '1.1',
        TranDtls: { TaxSch: 'GST', SupTyp: gstBreakdown.supplyType === 'INTRA_STATE' ? 'B2B-INTRA' : 'B2B-INTER', RegRev: 'N' },
        DocDtls: { Typ: 'INV', No: invoiceNumber, Dt: invoiceDate.toISOString().split('T')[0] },
        SellerDtls: { Gstin: '33AABCF9999K1Z8', LglNm: 'Kaveri Heritage Foods Pvt. Ltd. (Demo)', Stcd: factoryStateCode },
        BuyerDtls: { Gstin: order.customer.gstin || 'URP', LglNm: order.customer.name, Pos: order.customer.stateCode },
        ValDtls: {
          AssVal: gstBreakdown.taxableValue,
          CgstVal: gstBreakdown.cgstAmount,
          SgstVal: gstBreakdown.sgstAmount,
          IgstVal: gstBreakdown.igstAmount,
          TotInvVal: gstBreakdown.totalAmount,
        },
      };

      const created = await tx.invoice.create({
        data: {
          invoiceNumber,
          financialYear: fy,
          orderId: order.id,
          customerId: order.customerId,
          invoiceDate,
          dueDate: finalDueDate,
          placeOfSupply: order.customer.state,
          placeOfSupplyCode: order.customer.stateCode,
          factoryState,
          factoryStateCode,
          supplyType: gstBreakdown.supplyType,
          taxableValue: gstBreakdown.taxableValue,
          cgstAmount: gstBreakdown.cgstAmount,
          sgstAmount: gstBreakdown.sgstAmount,
          igstAmount: gstBreakdown.igstAmount,
          totalAmount: gstBreakdown.totalAmount,
          customerNameSnapshot: order.customer.name,
          customerGstinSnapshot: order.customer.gstin,
          billingAddressSnapshot: order.customer.billingAddress,
          shippingAddressSnapshot: order.customer.shippingAddress,
          eInvoiceMockJson,
          createdById: req.user.id,
          items: {
            create: gstBreakdown.items.map((i) => ({
              productId: i.productId,
              productNameSnapshot: i.productNameSnapshot,
              hsnCodeSnapshot: i.hsnCodeSnapshot,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              taxableValue: i.taxableValue,
              gstRate: i.gstRate,
              cgstRate: i.cgstRate,
              cgstAmount: i.cgstAmount,
              sgstRate: i.sgstRate,
              sgstAmount: i.sgstAmount,
              igstRate: i.igstRate,
              igstAmount: i.igstAmount,
              lineTotal: i.lineTotal,
            })),
          },
        },
        include: {
          customer: true,
          items: { include: { product: true } },
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: { status: 'INVOICED' },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_INVOICE',
        entityType: 'Invoice',
        entityId: created.id,
        referenceNumber: created.invoiceNumber,
        newValues: {
          invoiceNumber,
          totalAmount: created.totalAmount,
          supplyType: created.supplyType,
        },
        ipAddress: req.ip,
      });

      return created;
    });

    return sendSuccess(res, invoice, 'GST invoice generated successfully', 201);
  } catch (err) {
    next(err);
  }
}

export async function listInvoices(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { status, customerId, financialYear, startDate, endDate, search } = req.query;

    const where = {
      ...(status ? { status } : {}),
      ...(customerId ? { customerId: Number(customerId) } : {}),
      ...(financialYear ? { financialYear } : {}),
      ...(startDate || endDate
        ? {
            invoiceDate: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { invoiceNumber: { contains: search, mode: 'insensitive' } },
              { customerNameSnapshot: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: {
          customer: true,
          order: { select: { id: true, orderNumber: true, salesman: { select: { id: true, name: true } } } },
          items: true,
          payments: true,
          dispatches: true,
        },
        orderBy: [{ invoiceDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.invoice.count({ where }),
    ]);

    const enriched = items.map((inv) => {
      const outstanding = round2(d(inv.totalAmount).minus(d(inv.paidAmount)).minus(d(inv.creditedAmount))).toNumber();
      return {
        ...inv,
        outstandingAmount: Math.max(0, outstanding),
      };
    });

    return sendPaginated(res, { items: enriched, total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function getInvoice(req, res, next) {
  try {
    const id = Number(req.params.id);
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        order: {
          include: {
            salesman: { select: { id: true, name: true, code: true, phone: true } },
          },
        },
        items: { include: { product: true } },
        dispatches: { include: { items: true, dispatchedBy: { select: { id: true, name: true } } } },
        payments: { include: { recordedBy: { select: { id: true, name: true } } } },
        creditNotes: true,
      },
    });
    if (!invoice) throw new NotFoundError('Invoice not found');

    const outstandingAmount = Math.max(
      0,
      round2(d(invoice.totalAmount).minus(d(invoice.paidAmount)).minus(d(invoice.creditedAmount))).toNumber()
    );

    return sendSuccess(res, { ...invoice, outstandingAmount });
  } catch (err) {
    next(err);
  }
}

export async function downloadInvoicePdf(req, res, next) {
  try {
    const id = Number(req.params.id);
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        items: { include: { product: true } },
      },
    });
    if (!invoice) throw new NotFoundError('Invoice not found');

    const filename = `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);

    generateInvoicePdf(invoice, res);
  } catch (err) {
    next(err);
  }
}

export async function cancelInvoice(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { reason, restockReturned } = req.body;

    const creditNote = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id },
        include: { items: true, dispatches: true, customer: true },
      });
      if (!invoice) throw new NotFoundError('Invoice not found');
      if (invoice.status === 'CANCELLED') {
        throw new BadRequestError('Invoice is already cancelled');
      }

      const fy = getFinancialYear();
      const creditNoteNumber = await nextDocumentNumber(tx, 'CRN', new Date(), true);

      // Create credit note reversing financial liability
      const crn = await tx.creditNote.create({
        data: {
          creditNoteNumber,
          financialYear: fy,
          invoiceId: invoice.id,
          customerId: invoice.customerId,
          reason,
          taxableValue: invoice.taxableValue,
          cgstAmount: invoice.cgstAmount,
          sgstAmount: invoice.sgstAmount,
          igstAmount: invoice.igstAmount,
          totalAmount: invoice.totalAmount,
          restockReturned: Boolean(restockReturned),
          createdById: req.user.id,
        },
      });

      // If products were physically dispatched and restock is requested, reverse stock into finished goods
      if (restockReturned && invoice.dispatchStatus !== 'PENDING') {
        for (const item of invoice.items) {
          if (d(item.dispatchedQty).gt(0)) {
            await recordStockMovement(tx, {
              itemCategory: 'FINISHED_GOOD',
              productId: item.productId,
              movementType: 'CUSTOMER_RETURN',
              direction: 'IN',
              quantity: item.dispatchedQty,
              baseUnit: 'packet',
              unitRate: item.unitPrice,
              transactionDate: new Date(),
              sourceDocType: 'CREDIT_NOTE',
              sourceDocId: crn.id,
              sourceDocRef: creditNoteNumber,
              description: `Restock return from cancelled invoice ${invoice.invoiceNumber}`,
              performedById: req.user.id,
            });
          }
        }
      }

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          status: 'CANCELLED',
          creditedAmount: invoice.totalAmount,
        },
      });

      await tx.order.update({
        where: { id: invoice.orderId },
        data: { status: 'CANCELLED' },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CANCEL_INVOICE_WITH_CREDIT_NOTE',
        entityType: 'Invoice',
        entityId: invoice.id,
        referenceNumber: invoice.invoiceNumber,
        newValues: { creditNoteNumber, reason, restockReturned },
        ipAddress: req.ip,
      });

      return crn;
    });

    return sendSuccess(res, creditNote, 'Invoice cancelled and credit note issued');
  } catch (err) {
    next(err);
  }
}
