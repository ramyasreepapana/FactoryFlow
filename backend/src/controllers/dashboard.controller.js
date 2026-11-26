import { prisma } from '../config/prisma.js';
import { d, round2, toNumber } from '../utils/decimal.js';
import { sendSuccess } from '../utils/response.js';

export async function getDashboardKpis(req, res, next) {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);

    // Sales metrics
    const [todayOrders, monthInvoices, pendingApprovals, lowStockCount, unreadNotifs] = await Promise.all([
      prisma.order.aggregate({
        where: { orderDate: { gte: todayStart } },
        _count: { id: true },
        _sum: { totalAmount: true },
      }),
      prisma.invoice.aggregate({
        where: { invoiceDate: { gte: monthStart }, status: { not: 'CANCELLED' } },
        _count: { id: true },
        _sum: { totalAmount: true, paidAmount: true },
      }),
      prisma.order.count({
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
      }),
      prisma.inventoryBalance.findMany({
        include: { material: true, product: true },
      }),
      prisma.notification.count({
        where: {
          isRead: false,
          OR: [{ targetRole: req.user.role }, { userId: req.user.id }],
        },
      }),
    ]);

    const lowStockItems = lowStockCount.filter((b) => {
      const reorder = b.material ? toNumber(b.material.reorderLevel) : toNumber(b.product?.reorderLevel || 0);
      return toNumber(b.physicalQty) <= reorder;
    });

    // Recent production runs
    const recentRuns = await prisma.productionRun.findMany({
      where: { status: 'POSTED' },
      take: 5,
      orderBy: { postedAt: 'desc' },
      include: { product: true },
    });

    const averageMarginPct =
      recentRuns.length > 0
        ? round2(
            recentRuns.reduce((acc, r) => acc.plus(d(r.marginPct)), d(0)).div(recentRuns.length)
          ).toNumber()
        : 0;

    const totalReceivables = round2(
      d(monthInvoices._sum.totalAmount || 0).minus(d(monthInvoices._sum.paidAmount || 0))
    ).toNumber();

    return sendSuccess(res, {
      today: {
        orderCount: todayOrders._count.id || 0,
        salesAmount: toNumber(todayOrders._sum.totalAmount || 0),
      },
      month: {
        invoiceCount: monthInvoices._count.id || 0,
        revenueAmount: toNumber(monthInvoices._sum.totalAmount || 0),
        collectionAmount: toNumber(monthInvoices._sum.paidAmount || 0),
        receivablesAmount: Math.max(0, totalReceivables),
      },
      operations: {
        pendingApprovals,
        lowStockAlertsCount: lowStockItems.length,
        unreadNotificationsCount: unreadNotifs,
        averageManufacturingMarginPct: averageMarginPct,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listNotifications(req, res, next) {
  try {
    const notifications = await prisma.notification.findMany({
      where: {
        OR: [{ targetRole: req.user.role }, { userId: req.user.id }, { targetRole: null, userId: null }],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return sendSuccess(res, notifications);
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const id = Number(req.params.id);
    await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
    return sendSuccess(res, null, 'Marked as read');
  } catch (err) {
    next(err);
  }
}
