import { prisma } from '../config/prisma.js';
import { d, round2, toNumber } from '../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { nextDocumentNumber } from '../utils/financialYear.js';
import { parsePagination, sendPaginated, sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function recordPayment(req, res, next) {
  try {
    const { customerId, invoiceId, paymentDate, amount, paymentMethod, transactionRef, notes, clientSubmissionId } =
      req.body;

    if (clientSubmissionId) {
      const existing = await prisma.payment.findUnique({
        where: { clientSubmissionId },
        include: { customer: true, invoice: true },
      });
      if (existing) {
        return sendSuccess(res, existing, 'Payment already recorded (idempotent replay)', 200);
      }
    }

    const payment = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
        include: { customer: true },
      });

      if (!invoice) throw new NotFoundError('Invoice not found');
      if (invoice.customerId !== customerId) {
        throw new BadRequestError('Customer ID does not match invoice customer');
      }
      if (invoice.status === 'CANCELLED') {
        throw new BadRequestError('Cannot record payment for a cancelled invoice');
      }

      const total = d(invoice.totalAmount);
      const paid = d(invoice.paidAmount);
      const credited = d(invoice.creditedAmount);
      const outstanding = round2(total.minus(paid).minus(credited));
      const payAmount = round2(amount);

      if (payAmount.gt(outstanding)) {
        throw new BadRequestError(
          `Payment amount (Rs.${payAmount}) exceeds invoice outstanding balance (Rs.${outstanding})`
        );
      }

      const txDate = paymentDate || new Date();
      const paymentNumber = await nextDocumentNumber(tx, 'REC', txDate, true);

      const created = await tx.payment.create({
        data: {
          paymentNumber,
          customerId,
          invoiceId,
          paymentDate: txDate,
          amount: payAmount.toNumber(),
          paymentMethod,
          transactionRef: transactionRef || null,
          notes: notes || null,
          clientSubmissionId: clientSubmissionId || null,
          recordedById: req.user.id,
        },
        include: {
          customer: true,
          invoice: true,
          recordedBy: { select: { id: true, name: true } },
        },
      });

      const nextPaid = round2(paid.plus(payAmount));
      const nextOutstanding = round2(total.minus(nextPaid).minus(credited));
      const nextStatus = nextOutstanding.lte(0) ? 'PAID' : 'PARTIALLY_PAID';

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: nextPaid.toNumber(),
          status: nextStatus,
        },
      });

      await recordAuditLog(tx, {
        userId: req.user.id,
        userRole: req.user.role,
        action: 'RECORD_PAYMENT',
        entityType: 'Payment',
        entityId: created.id,
        referenceNumber: created.paymentNumber,
        newValues: {
          invoiceNumber: invoice.invoiceNumber,
          amount: payAmount.toNumber(),
          paymentMethod,
          remainingOutstanding: nextOutstanding.toNumber(),
        },
        ipAddress: req.ip,
      });

      return {
        ...created,
        remainingInvoiceOutstanding: nextOutstanding.toNumber(),
      };
    });

    return sendSuccess(res, payment, 'Payment recorded successfully', 201);
  } catch (err) {
    next(err);
  }
}

export async function listPayments(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { customerId, invoiceId, paymentMethod, startDate, endDate, search } = req.query;

    const where = {
      ...(customerId ? { customerId: Number(customerId) } : {}),
      ...(invoiceId ? { invoiceId: Number(invoiceId) } : {}),
      ...(paymentMethod ? { paymentMethod } : {}),
      ...(startDate || endDate
        ? {
            paymentDate: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { paymentNumber: { contains: search, mode: 'insensitive' } },
              { transactionRef: { contains: search, mode: 'insensitive' } },
              { customer: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          customer: true,
          invoice: { select: { id: true, invoiceNumber: true, totalAmount: true } },
          recordedBy: { select: { id: true, name: true } },
        },
        orderBy: [{ paymentDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.payment.count({ where }),
    ]);

    return sendPaginated(res, { items, total, page, limit });
  } catch (err) {
    next(err);
  }
}

/**
 * Calculates customer outstanding balance with documented ageing analysis:
 * - Current (Not yet due)
 * - 1-30 days overdue
 * - 31-60 days overdue
 * - 61-90 days overdue
 * - 90+ days overdue
 */
export async function getCustomerReceivables(_req, res, next) {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { status: { in: ['POSTED', 'PARTIALLY_PAID'] } },
      include: { customer: true },
      orderBy: { invoiceDate: 'asc' },
    });

    const now = new Date();
    const customerMap = new Map();

    for (const inv of invoices) {
      const outstanding = round2(
        d(inv.totalAmount).minus(d(inv.paidAmount)).minus(d(inv.creditedAmount))
      ).toNumber();
      if (outstanding <= 0) continue;

      const dueDate = new Date(inv.dueDate);
      const daysOverdue = Math.floor((now - dueDate) / (1000 * 60 * 60 * 24));

      let curr = customerMap.get(inv.customerId);
      if (!curr) {
        curr = {
          customerId: inv.customerId,
          customerName: inv.customer.name,
          customerCode: inv.customer.code,
          phone: inv.customer.phone,
          state: inv.customer.state,
          totalOutstanding: 0,
          current: 0,
          overdue1To30: 0,
          overdue31To60: 0,
          overdue61To90: 0,
          overdue90Plus: 0,
          invoices: [],
        };
        customerMap.set(inv.customerId, curr);
      }

      curr.totalOutstanding = round2(d(curr.totalOutstanding).plus(outstanding)).toNumber();

      if (daysOverdue <= 0) {
        curr.current = round2(d(curr.current).plus(outstanding)).toNumber();
      } else if (daysOverdue <= 30) {
        curr.overdue1To30 = round2(d(curr.overdue1To30).plus(outstanding)).toNumber();
      } else if (daysOverdue <= 60) {
        curr.overdue31To60 = round2(d(curr.overdue31To60).plus(outstanding)).toNumber();
      } else if (daysOverdue <= 90) {
        curr.overdue61To90 = round2(d(curr.overdue61To90).plus(outstanding)).toNumber();
      } else {
        curr.overdue90Plus = round2(d(curr.overdue90Plus).plus(outstanding)).toNumber();
      }

      curr.invoices.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        dueDate: inv.dueDate,
        totalAmount: toNumber(inv.totalAmount),
        paidAmount: toNumber(inv.paidAmount),
        outstanding,
        daysOverdue: Math.max(0, daysOverdue),
      });
    }

    const results = Array.from(customerMap.values());
    return sendSuccess(res, results);
  } catch (err) {
    next(err);
  }
}
