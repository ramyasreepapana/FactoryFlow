import { prisma } from '../config/prisma.js';
import { d, round2, round4, toNumber } from '../utils/decimal.js';
import { sendSuccess } from '../utils/response.js';
import { exportToCsv, exportToExcel } from '../services/reportExport.service.js';

export async function getSalesRegister(req, res, next) {
  try {
    const { startDate, endDate, customerId, format } = req.query;

    const where = {
      ...(customerId ? { customerId: Number(customerId) } : {}),
      ...(startDate || endDate
        ? {
            invoiceDate: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
    };

    const invoices = await prisma.invoice.findMany({
      where,
      include: { customer: true, items: true, order: { select: { orderNumber: true } } },
      orderBy: { invoiceDate: 'desc' },
    });

    const rows = invoices.map((inv) => ({
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: new Date(inv.invoiceDate).toLocaleDateString('en-IN'),
      customerName: inv.customerNameSnapshot,
      customerGstin: inv.customerGstinSnapshot || 'URP',
      state: inv.placeOfSupply,
      supplyType: inv.supplyType,
      taxableValue: toNumber(inv.taxableValue),
      cgstAmount: toNumber(inv.cgstAmount),
      sgstAmount: toNumber(inv.sgstAmount),
      igstAmount: toNumber(inv.igstAmount),
      totalAmount: toNumber(inv.totalAmount),
      paidAmount: toNumber(inv.paidAmount),
      status: inv.status,
    }));

    if (format === 'csv') {
      const cols = [
        { key: 'invoiceNumber', header: 'Invoice Number' },
        { key: 'invoiceDate', header: 'Date' },
        { key: 'customerName', header: 'Customer' },
        { key: 'customerGstin', header: 'GSTIN' },
        { key: 'state', header: 'State' },
        { key: 'supplyType', header: 'Supply Type' },
        { key: 'taxableValue', header: 'Taxable (Rs.)' },
        { key: 'cgstAmount', header: 'CGST (Rs.)' },
        { key: 'sgstAmount', header: 'SGST (Rs.)' },
        { key: 'igstAmount', header: 'IGST (Rs.)' },
        { key: 'totalAmount', header: 'Total (Rs.)' },
        { key: 'paidAmount', header: 'Paid (Rs.)' },
        { key: 'status', header: 'Status' },
      ];
      return exportToCsv(res, 'sales_register', cols, rows);
    }

    if (format === 'excel') {
      const cols = [
        { key: 'invoiceNumber', header: 'Invoice Number', width: 20 },
        { key: 'invoiceDate', header: 'Date', width: 15 },
        { key: 'customerName', header: 'Customer', width: 25 },
        { key: 'customerGstin', header: 'GSTIN', width: 18 },
        { key: 'state', header: 'State', width: 16 },
        { key: 'supplyType', header: 'Supply Type', width: 16 },
        { key: 'taxableValue', header: 'Taxable (Rs.)', width: 14 },
        { key: 'cgstAmount', header: 'CGST (Rs.)', width: 14 },
        { key: 'sgstAmount', header: 'SGST (Rs.)', width: 14 },
        { key: 'igstAmount', header: 'IGST (Rs.)', width: 14 },
        { key: 'totalAmount', header: 'Total (Rs.)', width: 16 },
        { key: 'paidAmount', header: 'Paid (Rs.)', width: 14 },
        { key: 'status', header: 'Status', width: 14 },
      ];
      return exportToExcel(res, 'sales_register', 'Sales Register', cols, rows);
    }

    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
}

export async function getGstOutwardSummary(req, res, next) {
  try {
    const { startDate, endDate, format } = req.query;

    const where = {
      status: { not: 'CANCELLED' },
      ...(startDate || endDate
        ? {
            invoiceDate: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
    };

    const invoices = await prisma.invoice.findMany({
      where,
      include: { customer: true, items: true },
    });

    let b2bTaxable = d(0);
    let b2bCgst = d(0);
    let b2bSgst = d(0);
    let b2bIgst = d(0);

    let intraTaxable = d(0);
    let intraCgst = d(0);
    let intraSgst = d(0);

    let interTaxable = d(0);
    let interIgst = d(0);

    const hsnMap = new Map();

    for (const inv of invoices) {
      const taxable = d(inv.taxableValue);
      const cgst = d(inv.cgstAmount);
      const sgst = d(inv.sgstAmount);
      const igst = d(inv.igstAmount);

      b2bTaxable = b2bTaxable.plus(taxable);
      b2bCgst = b2bCgst.plus(cgst);
      b2bSgst = b2bSgst.plus(sgst);
      b2bIgst = b2bIgst.plus(igst);

      if (inv.supplyType === 'INTRA_STATE') {
        intraTaxable = intraTaxable.plus(taxable);
        intraCgst = intraCgst.plus(cgst);
        intraSgst = intraSgst.plus(sgst);
      } else {
        interTaxable = interTaxable.plus(taxable);
        interIgst = interIgst.plus(igst);
      }

      for (const item of inv.items) {
        const hsn = item.hsnCodeSnapshot || 'Unknown';
        const curr = hsnMap.get(hsn) || {
          hsnCode: hsn,
          description: item.productNameSnapshot,
          totalQty: 0,
          totalTaxable: 0,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalAmount: 0,
        };
        curr.totalQty = round2(d(curr.totalQty).plus(d(item.quantity))).toNumber();
        curr.totalTaxable = round2(d(curr.totalTaxable).plus(d(item.taxableValue))).toNumber();
        curr.cgstAmount = round2(d(curr.cgstAmount).plus(d(item.cgstAmount))).toNumber();
        curr.sgstAmount = round2(d(curr.sgstAmount).plus(d(item.sgstAmount))).toNumber();
        curr.igstAmount = round2(d(curr.igstAmount).plus(d(item.igstAmount))).toNumber();
        curr.totalAmount = round2(d(curr.totalAmount).plus(d(item.lineTotal))).toNumber();
        hsnMap.set(hsn, curr);
      }
    }

    const summary = {
      gstr3bMapping: {
        table3_1_a_outwardTaxableSupplies: {
          taxableValue: round2(b2bTaxable).toNumber(),
          integratedTax: round2(b2bIgst).toNumber(),
          centralTax: round2(b2bCgst).toNumber(),
          stateTax: round2(b2bSgst).toNumber(),
          totalTax: round2(b2bIgst.plus(b2bCgst).plus(b2bSgst)).toNumber(),
        },
      },
      gstr1Mapping: {
        table4_b2b_invoices: {
          count: invoices.length,
          taxableValue: round2(b2bTaxable).toNumber(),
          cgst: round2(b2bCgst).toNumber(),
          sgst: round2(b2bSgst).toNumber(),
          igst: round2(b2bIgst).toNumber(),
          totalInvoiceValue: round2(b2bTaxable.plus(b2bCgst).plus(b2bSgst).plus(b2bIgst)).toNumber(),
        },
        intraStateSummary: {
          taxableValue: round2(intraTaxable).toNumber(),
          cgst: round2(intraCgst).toNumber(),
          sgst: round2(intraSgst).toNumber(),
        },
        interStateSummary: {
          taxableValue: round2(interTaxable).toNumber(),
          igst: round2(interIgst).toNumber(),
        },
        table12_hsnSummary: Array.from(hsnMap.values()),
      },
    };

    if (format === 'csv' || format === 'excel') {
      const rows = summary.gstr1Mapping.table12_hsnSummary;
      const cols = [
        { key: 'hsnCode', header: 'HSN Code', width: 14 },
        { key: 'description', header: 'Description', width: 24 },
        { key: 'totalQty', header: 'Total Quantity', width: 15 },
        { key: 'totalTaxable', header: 'Taxable (Rs.)', width: 15 },
        { key: 'cgstAmount', header: 'CGST (Rs.)', width: 14 },
        { key: 'sgstAmount', header: 'SGST (Rs.)', width: 14 },
        { key: 'igstAmount', header: 'IGST (Rs.)', width: 14 },
        { key: 'totalAmount', header: 'Total (Rs.)', width: 16 },
      ];
      if (format === 'csv') return exportToCsv(res, 'gst_outward_summary', cols, rows);
      return exportToExcel(res, 'gst_outward_summary', 'GST Summary', cols, rows);
    }

    return sendSuccess(res, summary);
  } catch (err) {
    next(err);
  }
}

export async function getPurchaseRegister(req, res, next) {
  try {
    const { startDate, endDate, supplierId, format } = req.query;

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
    };

    const purchases = await prisma.purchase.findMany({
      where,
      include: {
        supplier: true,
        items: { include: { material: true, unit: true } },
      },
      orderBy: { purchaseDate: 'desc' },
    });

    const rows = purchases.flatMap((p) =>
      p.items.map((i) => ({
        purchaseNumber: p.purchaseNumber,
        purchaseDate: new Date(p.purchaseDate).toLocaleDateString('en-IN'),
        supplierName: p.supplier.name,
        supplierGstin: p.supplier.gstin || 'URP',
        referenceNumber: p.referenceNumber || '',
        materialName: i.material.name,
        quantity: toNumber(i.quantity),
        unit: i.unit.code,
        baseQuantity: toNumber(i.baseQuantity),
        unitRate: toNumber(i.unitRate),
        lineTotal: toNumber(i.lineTotal),
      }))
    );

    if (format === 'csv') {
      const cols = [
        { key: 'purchaseNumber', header: 'Purchase Number' },
        { key: 'purchaseDate', header: 'Date' },
        { key: 'supplierName', header: 'Supplier' },
        { key: 'materialName', header: 'Material' },
        { key: 'quantity', header: 'Qty' },
        { key: 'unit', header: 'Unit' },
        { key: 'unitRate', header: 'Rate (Rs.)' },
        { key: 'lineTotal', header: 'Total (Rs.)' },
      ];
      return exportToCsv(res, 'purchase_register', cols, rows);
    }

    if (format === 'excel') {
      const cols = [
        { key: 'purchaseNumber', header: 'Purchase Number', width: 18 },
        { key: 'purchaseDate', header: 'Date', width: 14 },
        { key: 'supplierName', header: 'Supplier', width: 25 },
        { key: 'materialName', header: 'Material', width: 22 },
        { key: 'quantity', header: 'Qty', width: 12 },
        { key: 'unit', header: 'Unit', width: 10 },
        { key: 'unitRate', header: 'Rate (Rs.)', width: 14 },
        { key: 'lineTotal', header: 'Total (Rs.)', width: 16 },
      ];
      return exportToExcel(res, 'purchase_register', 'Purchase Register', cols, rows);
    }

    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
}

/**
 * Historical stock balance report up to a given date:
 * opening balance + receipts - issues - dispatches ± adjustments up to asOfDate.
 */
export async function getHistoricalStockReport(req, res, next) {
  try {
    const { asOfDate, itemCategory, format } = req.query;
    const targetDate = asOfDate ? new Date(new Date(asOfDate).setHours(23, 59, 59, 999)) : new Date();

    const movements = await prisma.stockMovement.findMany({
      where: {
        transactionDate: { lte: targetDate },
        ...(itemCategory ? { itemCategory } : {}),
      },
      include: { material: true, product: true },
      orderBy: { transactionDate: 'asc' },
    });

    const itemMap = new Map();

    for (const m of movements) {
      const key = m.materialId ? `MAT:${m.materialId}` : `PRD:${m.productId}`;
      let curr = itemMap.get(key);
      if (!curr) {
        curr = {
          itemCategory: m.itemCategory,
          itemId: m.materialId || m.productId,
          code: m.material?.code || m.product?.code,
          name: m.material?.name || m.product?.name,
          baseUnit: m.baseUnit,
          openingStock: 0,
          totalReceipts: 0,
          totalIssues: 0,
          closingStock: 0,
          latestUnitRate: toNumber(m.unitRate),
        };
        itemMap.set(key, curr);
      }

      const qty = d(m.quantity);
      if (m.movementType === 'OPENING_STOCK') {
        curr.openingStock = round4(d(curr.openingStock).plus(qty)).toNumber();
      } else if (m.direction === 'IN') {
        curr.totalReceipts = round4(d(curr.totalReceipts).plus(qty)).toNumber();
      } else {
        curr.totalIssues = round4(d(curr.totalIssues).plus(qty)).toNumber();
      }

      curr.latestUnitRate = toNumber(m.unitRate);
      curr.closingStock = round4(
        d(curr.openingStock).plus(d(curr.totalReceipts)).minus(d(curr.totalIssues))
      ).toNumber();
      curr.totalValuation = round2(d(curr.closingStock).mul(d(curr.latestUnitRate))).toNumber();
    }

    const rows = Array.from(itemMap.values());

    if (format === 'csv' || format === 'excel') {
      const cols = [
        { key: 'itemCategory', header: 'Category', width: 20 },
        { key: 'code', header: 'Item Code', width: 16 },
        { key: 'name', header: 'Item Name', width: 24 },
        { key: 'baseUnit', header: 'Unit', width: 10 },
        { key: 'openingStock', header: 'Opening Qty', width: 14 },
        { key: 'totalReceipts', header: 'Receipts (+)', width: 14 },
        { key: 'totalIssues', header: 'Issues (-)', width: 14 },
        { key: 'closingStock', header: 'Closing Stock', width: 15 },
        { key: 'latestUnitRate', header: 'Valuation Rate', width: 15 },
        { key: 'totalValuation', header: 'Valuation (Rs.)', width: 16 },
      ];
      if (format === 'csv') return exportToCsv(res, 'stock_report', cols, rows);
      return exportToExcel(res, 'stock_report', 'Stock Report', cols, rows);
    }

    return sendSuccess(res, { asOfDate: targetDate, items: rows });
  } catch (err) {
    next(err);
  }
}

export async function getProductionVarianceReport(req, res, next) {
  try {
    const { startDate, endDate, productId, format } = req.query;

    const where = {
      status: 'POSTED',
      ...(productId ? { productId: Number(productId) } : {}),
      ...(startDate || endDate
        ? {
            startedAt: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) } : {}),
            },
          }
        : {}),
    };

    const runs = await prisma.productionRun.findMany({
      where,
      include: {
        product: true,
        consumptions: { include: { material: { include: { baseUnit: true } } } },
      },
      orderBy: { startedAt: 'desc' },
    });

    const rows = runs.map((r) => ({
      runNumber: r.runNumber,
      date: new Date(r.startedAt).toLocaleDateString('en-IN'),
      productName: r.product.name,
      batches: toNumber(r.batches),
      plannedOutput: toNumber(r.plannedOutputQty),
      actualOutput: toNumber(r.actualGoodOutputQty),
      wastageQty: toNumber(r.wastageQty),
      damagedPouches: toNumber(r.damagedPouchQty),
      yieldVariancePct: toNumber(r.yieldVariancePct),
      isYieldFlagged: r.isYieldVarianceFlagged,
      totalCost: toNumber(r.totalManufacturingCost),
      costPerPacket: toNumber(r.costPerPacket),
      marginPerPacket: toNumber(r.marginPerPacket),
      marginPct: toNumber(r.marginPct),
      materialVariances: r.consumptions.map((c) => ({
        material: c.material.name,
        planned: toNumber(c.plannedQty),
        actual: toNumber(c.actualQty),
        variancePct: toNumber(c.variancePct),
        isFlagged: c.isFlagged,
      })),
    }));

    if (format === 'csv' || format === 'excel') {
      const flatRows = rows.map((r) => ({
        runNumber: r.runNumber,
        date: r.date,
        productName: r.productName,
        batches: r.batches,
        plannedOutput: r.plannedOutput,
        actualOutput: r.actualOutput,
        yieldVariancePct: `${r.yieldVariancePct}%`,
        isYieldFlagged: r.isYieldFlagged ? 'YES' : 'NO',
        totalCost: r.totalCost,
        costPerPacket: r.costPerPacket,
        marginPerPacket: r.marginPerPacket,
        marginPct: `${r.marginPct}%`,
      }));

      const cols = [
        { key: 'runNumber', header: 'Run Number', width: 16 },
        { key: 'date', header: 'Date', width: 14 },
        { key: 'productName', header: 'Product', width: 22 },
        { key: 'batches', header: 'Batches', width: 10 },
        { key: 'plannedOutput', header: 'Planned Pkts', width: 14 },
        { key: 'actualOutput', header: 'Actual Pkts', width: 14 },
        { key: 'yieldVariancePct', header: 'Yield Var %', width: 14 },
        { key: 'isYieldFlagged', header: 'Flagged?', width: 10 },
        { key: 'totalCost', header: 'Total Cost (Rs.)', width: 16 },
        { key: 'costPerPacket', header: 'Cost/Pkt (Rs.)', width: 15 },
        { key: 'marginPerPacket', header: 'Margin/Pkt (Rs.)', width: 15 },
        { key: 'marginPct', header: 'Margin %', width: 12 },
      ];

      if (format === 'csv') return exportToCsv(res, 'production_variance_report', cols, flatRows);
      return exportToExcel(res, 'production_variance_report', 'Production Variance', cols, flatRows);
    }

    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
}

export async function getCustomerSalesAnalytics(_req, res, next) {
  try {
    const orders = await prisma.order.findMany({
      where: { status: { in: ['APPROVED', 'INVOICED', 'PARTIALLY_DISPATCHED', 'DISPATCHED'] } },
      include: { customer: true, salesman: true, items: { include: { product: true } } },
    });

    const custMap = new Map();
    const prodMap = new Map();
    const salesMap = new Map();

    for (const ord of orders) {
      // Customer aggregation
      const cId = ord.customerId;
      const cCurr = custMap.get(cId) || { id: cId, name: ord.customer.name, orderCount: 0, totalSales: 0 };
      cCurr.orderCount += 1;
      cCurr.totalSales = round2(d(cCurr.totalSales).plus(d(ord.totalAmount))).toNumber();
      custMap.set(cId, cCurr);

      // Salesman aggregation
      const sId = ord.salesmanId;
      const sCurr = salesMap.get(sId) || { id: sId, name: ord.salesman.name, orderCount: 0, totalSales: 0 };
      sCurr.orderCount += 1;
      sCurr.totalSales = round2(d(sCurr.totalSales).plus(d(ord.totalAmount))).toNumber();
      salesMap.set(sId, sCurr);

      // Product aggregation
      for (const item of ord.items) {
        const pId = item.productId;
        const pCurr = prodMap.get(pId) || { id: pId, name: item.product.name, totalQty: 0, totalValue: 0 };
        pCurr.totalQty = round2(d(pCurr.totalQty).plus(d(item.quantity))).toNumber();
        pCurr.totalValue = round2(d(pCurr.totalValue).plus(d(item.lineTotal))).toNumber();
        prodMap.set(pId, pCurr);
      }
    }

    return sendSuccess(res, {
      byCustomer: Array.from(custMap.values()).sort((a, b) => b.totalSales - a.totalSales),
      byProduct: Array.from(prodMap.values()).sort((a, b) => b.totalValue - a.totalValue),
      bySalesman: Array.from(salesMap.values()).sort((a, b) => b.totalSales - a.totalSales),
    });
  } catch (err) {
    next(err);
  }
}

export async function getAuditActivityReport(req, res, next) {
  try {
    const { action, entityType, limit = 100 } = req.query;
    const logs = await prisma.auditLog.findMany({
      where: {
        ...(action ? { action } : {}),
        ...(entityType ? { entityType } : {}),
      },
      include: {
        user: { select: { id: true, name: true, code: true, role: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Number(limit) || 100),
    });
    return sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
}

/**
 * Stretch Goal: Tally ERP XML Outward Sales Export
 */
export async function exportTallyXml(_req, res, next) {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { status: { not: 'CANCELLED' } },
      include: { customer: true, items: true },
      orderBy: { invoiceDate: 'asc' },
    });

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE>\n  <HEADER>\n    <TALLYREQUEST>Import Data</TALLYREQUEST>\n  </HEADER>\n  <BODY>\n    <IMPORTDATA>\n      <REQUESTDESC>\n        <REPORTNAME>Vouchers</REPORTNAME>\n      </REQUESTDESC>\n      <REQUESTDATA>\n`;

    for (const inv of invoices) {
      const dtStr = new Date(inv.invoiceDate).toISOString().slice(0, 10).replace(/-/g, '');
      xml += `        <TALLYMESSAGE xmlns:UDF="TallyUDF">\n          <VOUCHER VCHTYPE="Sales" ACTION="Create">\n            <DATE>${dtStr}</DATE>\n            <VOUCHERNUMBER>${inv.invoiceNumber}</VOUCHERNUMBER>\n            <PARTYLEDGERNAME>${inv.customerNameSnapshot}</PARTYLEDGERNAME>\n            <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>\n            <BASICBUYERNAME>${inv.customerNameSnapshot}</BASICBUYERNAME>\n            <STATENAME>${inv.placeOfSupply}</STATENAME>\n            <AMOUNT>-${inv.totalAmount}</AMOUNT>\n          </VOUCHER>\n        </TALLYMESSAGE>\n`;
    }

    xml += `      </REQUESTDATA>\n    </IMPORTDATA>\n  </BODY>\n</ENVELOPE>`;

    res.setHeader('Content-Type', 'application/xml');
    res.setHeader('Content-Disposition', 'attachment; filename="factoryflow_tally_sales.xml"');
    return res.send(xml);
  } catch (err) {
    next(err);
  }
}
