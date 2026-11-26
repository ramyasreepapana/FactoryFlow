import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { resetDemoDatabase } from '../../prisma/reset-demo.js';

describe('Mandatory Benchmark Scenario (End-to-End Integration)', () => {
  let adminToken;
  let supervisorToken;
  let salesmanAToken;
  let salesmanBToken;

  let flourId;
  let oilId;
  let spiceId;
  let pouchId;
  let cartonId;
  let murukkuId;
  let retailerAId;
  let distributorBId;
  let supplier1Id;

  beforeAll(async () => {
    // Reset database to initial benchmark state (opening balances & master data)
    await resetDemoDatabase();

    // Authenticate all demo users
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@factoryflow.local',
      password: 'Factory@123',
    });
    adminToken = adminLogin.body.data.token;

    const supervisorLogin = await request(app).post('/api/auth/login').send({
      email: 'supervisor@factoryflow.local',
      password: 'Factory@123',
    });
    supervisorToken = supervisorLogin.body.data.token;

    const salesALogin = await request(app).post('/api/auth/login').send({
      email: 'salesman.a@factoryflow.local',
      password: 'Factory@123',
    });
    salesmanAToken = salesALogin.body.data.token;

    const salesBLogin = await request(app).post('/api/auth/login').send({
      email: 'salesman.b@factoryflow.local',
      password: 'Factory@123',
    });
    salesmanBToken = salesBLogin.body.data.token;

    // Fetch master IDs
    const [materials, products, customers, suppliers] = await Promise.all([
      prisma.material.findMany(),
      prisma.product.findMany(),
      prisma.customer.findMany(),
      prisma.supplier.findMany(),
    ]);

    flourId = materials.find((m) => m.code === 'MAT-FLOUR').id;
    oilId = materials.find((m) => m.code === 'MAT-OIL').id;
    spiceId = materials.find((m) => m.code === 'MAT-SPICE').id;
    pouchId = materials.find((m) => m.code === 'MAT-POUCH-200').id;
    cartonId = materials.find((m) => m.code === 'MAT-CARTON-20').id;
    murukkuId = products.find((p) => p.code === 'PRD-MRK-200').id;
    retailerAId = customers.find((c) => c.code === 'CUST-RET-A').id;
    distributorBId = customers.find((c) => c.code === 'CUST-DIST-B').id;
    supplier1Id = suppliers[0].id;
  });

  // Step 1: Record purchase of 60 kg flour at Rs.45/kg
  it('Step 1: Purchase 60 kg flour at Rs.45/kg -> Amount: Rs.2700, Stock: 160 kg, Avg Valuation: Rs.43.125/kg', async () => {
    const res = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${supervisorToken}`)
      .send({
        supplierId: supplier1Id,
        referenceNumber: 'PO-BENCH-001',
        items: [
          {
            materialId: flourId,
            quantity: 60,
            unitRate: 45,
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(Number(res.body.data.totalAmount)).toBe(2700);

    // Verify flour stock balance and weighted-average rate
    const flourBal = await prisma.inventoryBalance.findUnique({ where: { materialId: flourId } });
    expect(Number(flourBal.physicalQty)).toBe(160);
    expect(Number(flourBal.avgValuationRate)).toBe(43.125);
  });

  // Step 2 & 3: Production of Murukku 200 g
  let postedProductionRun;
  it('Step 2 & 3: Production run Murukku 200 g -> Consumptions, good output 188, damaged 6, cartons 9', async () => {
    const res = await request(app)
      .post('/api/production/runs')
      .set('Authorization', `Bearer ${supervisorToken}`)
      .send({
        productId: murukkuId,
        batches: 1,
        postImmediately: true,
        actualGoodOutputQty: 188,
        wastageQty: 0,
        damagedPouchQty: 6,
        consumptions: [
          { materialId: flourId, actualQty: 40 },
          { materialId: oilId, actualQty: 10.5 },
          { materialId: spiceId, actualQty: 1.2 },
          { materialId: pouchId, actualQty: 194, damagedQty: 6 },
          { materialId: cartonId, actualQty: 9 },
        ],
      });

    expect(res.status).toBe(201);
    postedProductionRun = res.body.data;

    // Check Variances
    expect(Number(postedProductionRun.yieldVariancePct)).toBe(-6);
    expect(postedProductionRun.isYieldVarianceFlagged).toBe(true);

    const oilCons = postedProductionRun.consumptions.find((c) => c.materialId === oilId);
    expect(Number(oilCons.variancePct)).toBe(5);
    expect(oilCons.isFlagged).toBe(true);

    // Check Closing Stock Balances
    const [flour, oil, spice, pouches, cartons, murukku] = await Promise.all([
      prisma.inventoryBalance.findUnique({ where: { materialId: flourId } }),
      prisma.inventoryBalance.findUnique({ where: { materialId: oilId } }),
      prisma.inventoryBalance.findUnique({ where: { materialId: spiceId } }),
      prisma.inventoryBalance.findUnique({ where: { materialId: pouchId } }),
      prisma.inventoryBalance.findUnique({ where: { materialId: cartonId } }),
      prisma.inventoryBalance.findUnique({ where: { productId: murukkuId } }),
    ]);

    expect(Number(flour.physicalQty)).toBe(120); // 100 + 60 - 40
    expect(Number(oil.physicalQty)).toBe(19.5); // 30 - 10.5
    expect(Number(spice.physicalQty)).toBe(3.8); // 5 - 1.2
    expect(Number(pouches.physicalQty)).toBe(306); // 500 - 194
    expect(Number(cartons.physicalQty)).toBe(21); // 30 - 9
    expect(Number(murukku.physicalQty)).toBe(238); // 50 opening + 188 produced
  });

  // Step 4: Salesman A places order for Retailer A (150 packets @ Rs.50)
  let orderRetailerA;
  it('Step 4: Salesman A places order for Retailer A (150 packets -> Taxable Rs.7500)', async () => {
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesmanAToken}`)
      .send({
        customerId: retailerAId,
        items: [{ productId: murukkuId, quantity: 150 }],
      });

    expect(res.status).toBe(201);
    orderRetailerA = res.body.data;
    expect(Number(orderRetailerA.subtotalAmount)).toBe(7500);
    expect(Number(orderRetailerA.totalAmount)).toBe(7875);
  });

  // Step 5: Admin approves order, generates intra-state GST invoice, dispatches 150 pkts
  let invoiceRetailerA;
  it('Step 5: Admin approves, raises GST invoice (CGST Rs.187.50 + SGST Rs.187.50 = Rs.7875) & dispatches -> FG Stock 88 pkts', async () => {
    // Approve
    const approveRes = await request(app)
      .post(`/api/orders/${orderRetailerA.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(200);

    // Invoice
    const invoiceRes = await request(app)
      .post('/api/billing/invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId: orderRetailerA.id });

    expect(invoiceRes.status).toBe(201);
    invoiceRetailerA = invoiceRes.body.data;
    expect(invoiceRetailerA.supplyType).toBe('INTRA_STATE');
    expect(Number(invoiceRetailerA.taxableValue)).toBe(7500);
    expect(Number(invoiceRetailerA.cgstAmount)).toBe(187.5);
    expect(Number(invoiceRetailerA.sgstAmount)).toBe(187.5);
    expect(Number(invoiceRetailerA.igstAmount)).toBe(0);
    expect(Number(invoiceRetailerA.totalAmount)).toBe(7875);

    // Dispatch
    const dispatchRes = await request(app)
      .post('/api/billing/dispatches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        invoiceId: invoiceRetailerA.id,
        shipmentRef: 'SHP-TN-001',
      });
    expect(dispatchRes.status).toBe(201);

    // Verify FG Stock is now 88 packets (238 - 150 = 88)
    const murukkuBal = await prisma.inventoryBalance.findUnique({ where: { productId: murukkuId } });
    expect(Number(murukkuBal.physicalQty)).toBe(88);
  });

  // Step 6: Salesman B places order for Distributor B (Karnataka: 120 packets) -> Shortage of 32 packets flagged
  it('Step 6: Salesman B places order for 120 pkts (Available 88 pkts -> Shortage 32 pkts flagged)', async () => {
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesmanBToken}`)
      .send({
        customerId: distributorBId,
        items: [{ productId: murukkuId, quantity: 120 }],
      });

    expect(res.status).toBe(201);
    const orderDistB = res.body.data;

    // Admin checks order details: shortage must be detected
    const orderCheck = await request(app)
      .get(`/api/orders/${orderDistB.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(orderCheck.body.data.hasStockShortage).toBe(true);
    const itemShortage = orderCheck.body.data.stockChecks[0];
    expect(itemShortage.requestedQty).toBe(120);
    expect(itemShortage.availableQty).toBe(88);
    expect(itemShortage.shortageQty).toBe(32);

    // Admin attempt to approve must be rejected with 400 Bad Request
    const approveFail = await request(app)
      .post(`/api/orders/${orderDistB.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(approveFail.status).toBe(400);
    expect(approveFail.body.message).toMatch(/insufficient stock/i);
  });

  // Step 7: Record payment of Rs.4000 from Retailer A -> Outstanding Rs.3875
  it('Step 7: Record payment of Rs.4000 from Retailer A -> Invoice Total: Rs.7875, Paid: Rs.4000, Outstanding: Rs.3875', async () => {
    const payRes = await request(app)
      .post('/api/billing/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerId: retailerAId,
        invoiceId: invoiceRetailerA.id,
        amount: 4000,
        paymentMethod: 'UPI',
        transactionRef: 'UPI-REF-998877',
      });

    expect(payRes.status).toBe(201);
    expect(Number(payRes.body.data.remainingInvoiceOutstanding)).toBe(3875);

    // Verify invoice outstanding via receivables endpoint
    const recRes = await request(app)
      .get('/api/billing/receivables')
      .set('Authorization', `Bearer ${adminToken}`);

    const retailerRec = recRes.body.data.find((r) => r.customerId === retailerAId);
    expect(Number(retailerRec.totalOutstanding)).toBe(3875);
  });

  // Step 8: Production costing with Labour (Rs.1200) and Gas/Power (Rs.600)
  it('Step 8: Add Labour (Rs.1200) + Gas/Power (Rs.600) -> Total Cost Rs.5855, Cost/Pkt Rs.31.14, Margin/Pkt Rs.18.86, Margin 37.71%', async () => {
    const overheadRes = await request(app)
      .post(`/api/production/runs/${postedProductionRun.id}/overheads`)
      .set('Authorization', `Bearer ${supervisorToken}`)
      .send({
        labourCost: 1200,
        gasAndPowerCost: 600,
      });

    expect(overheadRes.status).toBe(200);
    const updatedRun = overheadRes.body.data;

    expect(Number(updatedRun.totalManufacturingCost)).toBe(5855);
    expect(Number(updatedRun.costPerPacket)).toBeCloseTo(31.1436, 2);
    expect(Number(updatedRun.marginPerPacket)).toBeCloseTo(18.8564, 2);
    expect(Number(updatedRun.marginPct)).toBeCloseTo(37.71, 1);
  });

  // Step 9: Reports check
  it('Step 9: Monthly reports reflect accurate completed benchmark transactions', async () => {
    const [salesReg, gstSummary, stockRep, varRep] = await Promise.all([
      request(app).get('/api/reports/sales-register').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/reports/gst-summary').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/reports/stock-summary').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/reports/production-variance').set('Authorization', `Bearer ${adminToken}`),
    ]);

    expect(salesReg.status).toBe(200);
    expect(salesReg.body.data.length).toBeGreaterThan(0);

    expect(gstSummary.status).toBe(200);
    expect(gstSummary.body.data.gstr3bMapping.table3_1_a_outwardTaxableSupplies.taxableValue).toBe(7500);
    expect(gstSummary.body.data.gstr3bMapping.table3_1_a_outwardTaxableSupplies.totalTax).toBe(375);

    expect(stockRep.status).toBe(200);
    const murukkuStock = stockRep.body.data.items.find((i) => i.code === 'PRD-MRK-200');
    expect(murukkuStock.closingStock).toBe(88);

    expect(varRep.status).toBe(200);
    expect(Number(varRep.body.data[0].yieldVariancePct)).toBe(-6);
  });
});
