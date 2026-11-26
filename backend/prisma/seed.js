import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export async function seedDatabase() {
  console.log('Seeding FactoryFlow benchmark and demo master data...');

  const passwordHash = await bcrypt.hash('Factory@123', 10);

  // 1. Roles
  const roleDefs = [
    { code: 'SALESMAN', name: 'Field Salesman', description: 'Mobile field order capture & tracking' },
    { code: 'ADMIN', name: 'Factory Admin', description: 'Order verification, GST invoicing, dispatch & payments' },
    { code: 'PRODUCTION', name: 'Production Supervisor', description: 'Purchases, BOM, production runs & costing' },
    { code: 'AUDITOR', name: 'Accountant / Auditor', description: 'Read-only financial & audit reports' },
    { code: 'OWNER', name: 'Factory Owner', description: 'Executive KPIs, margins & alerts' },
  ];

  const roles = {};
  for (const r of roleDefs) {
    roles[r.code] = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
  }

  // 2. Demo Users
  const userDefs = [
    { code: 'USR-SLS-A', name: 'Salesman A (Arjun)', email: 'salesman.a@factoryflow.local', phone: '9840011001', roleCode: 'SALESMAN' },
    { code: 'USR-SLS-B', name: 'Salesman B (Karthik)', email: 'salesman.b@factoryflow.local', phone: '9840011002', roleCode: 'SALESMAN' },
    { code: 'USR-ADM-01', name: 'Meenakshi Sundaram (Admin)', email: 'admin@factoryflow.local', phone: '9840011003', roleCode: 'ADMIN' },
    { code: 'USR-PRD-01', name: 'Senthil Kumar (Supervisor)', email: 'supervisor@factoryflow.local', phone: '9840011004', roleCode: 'PRODUCTION' },
    { code: 'USR-AUD-01', name: 'Lakshmi Narayanan (Auditor)', email: 'auditor@factoryflow.local', phone: '9840011005', roleCode: 'AUDITOR' },
    { code: 'USR-OWN-01', name: 'Raghavan Iyer (Owner)', email: 'owner@factoryflow.local', phone: '9840011006', roleCode: 'OWNER' },
  ];

  const users = {};
  for (const u of userDefs) {
    users[u.code] = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, phone: u.phone, roleId: roles[u.roleCode].id, isActive: true },
      create: {
        code: u.code,
        name: u.name,
        email: u.email,
        passwordHash,
        phone: u.phone,
        roleId: roles[u.roleCode].id,
      },
    });
  }

  // 3. Units
  const unitDefs = [
    { code: 'g', name: 'Gram', category: 'WEIGHT', baseFactor: 1, isBase: true },
    { code: 'kg', name: 'Kilogram', category: 'WEIGHT', baseFactor: 1000, isBase: false },
    { code: 'ml', name: 'Millilitre', category: 'VOLUME', baseFactor: 1, isBase: true },
    { code: 'litre', name: 'Litre', category: 'VOLUME', baseFactor: 1000, isBase: false },
    { code: 'piece', name: 'Piece', category: 'COUNT', baseFactor: 1, isBase: true },
    { code: 'packet', name: 'Packet', category: 'COUNT', baseFactor: 1, isBase: true },
    { code: 'carton', name: 'Carton', category: 'COUNT', baseFactor: 20, isBase: false },
  ];

  const units = {};
  for (const un of unitDefs) {
    units[un.code] = await prisma.unit.upsert({
      where: { code: un.code },
      update: un,
      create: un,
    });
  }

  // 4. Products (Benchmark Product + 2 supporting South Indian snacks)
  const murukku = await prisma.product.upsert({
    where: { code: 'PRD-MRK-200' },
    update: {},
    create: {
      code: 'PRD-MRK-200',
      name: 'Murukku 200 g',
      sku: 'MRK-200G',
      category: 'Savouries',
      description: 'Traditional crispy rice & urad dal South Indian murukku (200 g pack)',
      packSizeValue: 200,
      packSizeUnit: 'g',
      packetsPerCarton: 20,
      sellingPrice: 50.0,
      hsnCode: '21069099',
      gstRate: 5.0,
      reorderLevel: 50,
      shelfLifeDays: 90,
      isActive: true,
    },
  });

  const mixture = await prisma.product.upsert({
    where: { code: 'PRD-MIX-250' },
    update: {},
    create: {
      code: 'PRD-MIX-250',
      name: 'Madras Mixture 250 g',
      sku: 'MIX-250G',
      category: 'Savouries',
      description: 'Spicy South Indian boondi, sev & roasted peanut mixture (250 g pack)',
      packSizeValue: 250,
      packSizeUnit: 'g',
      packetsPerCarton: 20,
      sellingPrice: 65.0,
      hsnCode: '21069099',
      gstRate: 5.0,
      reorderLevel: 40,
      shelfLifeDays: 90,
      isActive: true,
    },
  });

  const bananaChips = await prisma.product.upsert({
    where: { code: 'PRD-CHP-150' },
    update: {},
    create: {
      code: 'PRD-CHP-150',
      name: 'Nendran Banana Chips 150 g',
      sku: 'CHP-150G',
      category: 'Chips',
      description: 'Coconut-oil fried Nendran banana chips with black pepper (150 g pack)',
      packSizeValue: 150,
      packSizeUnit: 'g',
      packetsPerCarton: 24,
      sellingPrice: 55.0,
      hsnCode: '20081990',
      gstRate: 5.0,
      reorderLevel: 40,
      shelfLifeDays: 60,
      isActive: true,
    },
  });

  // Unit conversions
  const conversions = [
    { fromUnitId: units.kg.id, toUnitId: units.g.id, factor: 1000, productId: null },
    { fromUnitId: units.litre.id, toUnitId: units.ml.id, factor: 1000, productId: null },
    { fromUnitId: units.carton.id, toUnitId: units.packet.id, factor: 20, productId: murukku.id },
    { fromUnitId: units.carton.id, toUnitId: units.packet.id, factor: 20, productId: mixture.id },
    { fromUnitId: units.carton.id, toUnitId: units.packet.id, factor: 24, productId: bananaChips.id },
  ];
  for (const c of conversions) {
    const existing = await prisma.unitConversion.findFirst({
      where: { fromUnitId: c.fromUnitId, toUnitId: c.toUnitId, productId: c.productId },
    });
    if (!existing) {
      await prisma.unitConversion.create({ data: c });
    }
  }

  // 5. Materials (Exact benchmark materials)
  const materialDefs = [
    {
      code: 'MAT-FLOUR',
      name: 'Flour',
      materialType: 'RAW_MATERIAL',
      baseUnitId: units.kg.id,
      purchaseUnitId: units.kg.id,
      conversionFactor: 1,
      reorderLevel: 50,
      valuationRate: 42.0,
      openingQty: 100,
    },
    {
      code: 'MAT-OIL',
      name: 'Cooking Oil',
      materialType: 'RAW_MATERIAL',
      baseUnitId: units.litre.id,
      purchaseUnitId: units.litre.id,
      conversionFactor: 1,
      reorderLevel: 15,
      valuationRate: 140.0,
      openingQty: 30,
    },
    {
      code: 'MAT-SPICE',
      name: 'Salt and Spice Mix',
      materialType: 'RAW_MATERIAL',
      baseUnitId: units.kg.id,
      purchaseUnitId: units.kg.id,
      conversionFactor: 1,
      reorderLevel: 2,
      valuationRate: 200.0,
      openingQty: 5,
    },
    {
      code: 'MAT-POUCH-200',
      name: '200 g Pouch',
      materialType: 'PACKAGING_MATERIAL',
      baseUnitId: units.piece.id,
      purchaseUnitId: units.piece.id,
      conversionFactor: 1,
      reorderLevel: 150,
      valuationRate: 2.5,
      openingQty: 500,
    },
    {
      code: 'MAT-CARTON-20',
      name: 'Carton (20 Packets)',
      materialType: 'PACKAGING_MATERIAL',
      baseUnitId: units.piece.id,
      purchaseUnitId: units.piece.id,
      conversionFactor: 1,
      reorderLevel: 10,
      valuationRate: 15.0,
      openingQty: 30,
    },
  ];

  const materials = {};
  for (const m of materialDefs) {
    const { openingQty, ...matData } = m;
    const mat = await prisma.material.upsert({
      where: { code: m.code },
      update: {},
      create: matData,
    });
    materials[m.code] = { ...mat, openingQty };
  }

  // 6. Standard BOM for Murukku 200 g
  const bom = await prisma.billOfMaterials.upsert({
    where: { bomCode: 'BOM-MRK200-V1' },
    update: {},
    create: {
      bomCode: 'BOM-MRK200-V1',
      productId: murukku.id,
      version: 1,
      standardBatchSize: 1,
      expectedOutputQty: 200,
      notes: 'Standard benchmark recipe for Murukku 200 g (1 batch = 200 packets)',
      isActive: true,
      items: {
        create: [
          { materialId: materials['MAT-FLOUR'].id, standardQty: 40, unitId: units.kg.id },
          { materialId: materials['MAT-OIL'].id, standardQty: 10, unitId: units.litre.id },
          { materialId: materials['MAT-SPICE'].id, standardQty: 1.2, unitId: units.kg.id },
          { materialId: materials['MAT-POUCH-200'].id, standardQty: 200, unitId: units.piece.id },
          { materialId: materials['MAT-CARTON-20'].id, standardQty: 10, unitId: units.piece.id },
        ],
      },
    },
  });

  // Supporting BOM for Madras Mixture 250 g
  await prisma.billOfMaterials.upsert({
    where: { bomCode: 'BOM-MIX250-V1' },
    update: {},
    create: {
      bomCode: 'BOM-MIX250-V1',
      productId: mixture.id,
      version: 1,
      standardBatchSize: 1,
      expectedOutputQty: 160,
      notes: 'Standard recipe for Madras Mixture 250 g',
      isActive: true,
      items: {
        create: [
          { materialId: materials['MAT-FLOUR'].id, standardQty: 35, unitId: units.kg.id },
          { materialId: materials['MAT-OIL'].id, standardQty: 9, unitId: units.litre.id },
          { materialId: materials['MAT-SPICE'].id, standardQty: 1.5, unitId: units.kg.id },
          { materialId: materials['MAT-CARTON-20'].id, standardQty: 8, unitId: units.piece.id },
        ],
      },
    },
  });

  // 7. Suppliers
  await prisma.supplier.upsert({
    where: { code: 'SUP-001' },
    update: {},
    create: {
      code: 'SUP-001',
      name: 'Sri Cauvery Flour Mills (Demo)',
      contactPerson: 'Balasubramanian',
      phone: '9443122001',
      email: 'orders@cauveryflour.demo',
      address: '22 Rice Mill Road, Thanjavur, Tamil Nadu',
      state: 'Tamil Nadu',
      stateCode: '33',
      gstin: '33AAACS1111C1Z1',
    },
  });
  await prisma.supplier.upsert({
    where: { code: 'SUP-002' },
    update: {},
    create: {
      code: 'SUP-002',
      name: 'Kongu Edible Oils & Spices (Demo)',
      contactPerson: 'Palanisamy',
      phone: '9443122002',
      email: 'sales@konguoils.demo',
      address: '88 Perundurai Main Rd, Erode, Tamil Nadu',
      state: 'Tamil Nadu',
      stateCode: '33',
      gstin: '33AAACK2222D1Z2',
    },
  });
  await prisma.supplier.upsert({
    where: { code: 'SUP-003' },
    update: {},
    create: {
      code: 'SUP-003',
      name: 'Madurai PackTech Pvt Ltd (Demo)',
      contactPerson: 'Vijayakumar',
      phone: '9443122003',
      email: 'dispatch@maduraipack.demo',
      address: '15 Kappalur SIDCO, Madurai, Tamil Nadu',
      state: 'Tamil Nadu',
      stateCode: '33',
      gstin: '33AAACM3333E1Z3',
    },
  });

  // 8. Customers
  await prisma.customer.upsert({
    where: { code: 'CUST-RET-A' },
    update: {},
    create: {
      code: 'CUST-RET-A',
      name: 'Retailer A',
      customerType: 'RETAILER',
      contactPerson: 'Muruganandam',
      phone: '9842210001',
      email: 'retailer.a@demo.local',
      billingAddress: '45 Big Bazaar Street, Tiruchirappalli, Tamil Nadu - 620008',
      shippingAddress: '45 Big Bazaar Street, Tiruchirappalli, Tamil Nadu - 620008',
      state: 'Tamil Nadu',
      stateCode: '33',
      gstin: '33AABCR1234A1Z5',
      creditPeriodDays: 30,
      assignedSalesmanId: users['USR-SLS-A'].id,
    },
  });

  await prisma.customer.upsert({
    where: { code: 'CUST-DIST-B' },
    update: {},
    create: {
      code: 'CUST-DIST-B',
      name: 'Distributor B',
      customerType: 'DISTRIBUTOR',
      contactPerson: 'Prakash Rao',
      phone: '9845510002',
      email: 'distributor.b@demo.local',
      billingAddress: '102 APMC Yard, Yeshwanthpur, Bengaluru, Karnataka - 560022',
      shippingAddress: '102 APMC Yard, Yeshwanthpur, Bengaluru, Karnataka - 560022',
      state: 'Karnataka',
      stateCode: '29',
      gstin: '29AABCD5678B1Z2',
      creditPeriodDays: 30,
      assignedSalesmanId: users['USR-SLS-B'].id,
    },
  });

  await prisma.customer.upsert({
    where: { code: 'CUST-RET-C' },
    update: {},
    create: {
      code: 'CUST-RET-C',
      name: 'Kaveri Supermart',
      customerType: 'RETAILER',
      contactPerson: 'Selvaraj',
      phone: '9842210003',
      email: 'kaveri.mart@demo.local',
      billingAddress: '19 Anna Salai, Salem, Tamil Nadu - 636001',
      shippingAddress: '19 Anna Salai, Salem, Tamil Nadu - 636001',
      state: 'Tamil Nadu',
      stateCode: '33',
      gstin: '33AAACK7788C1Z9',
      creditPeriodDays: 15,
      assignedSalesmanId: users['USR-SLS-A'].id,
    },
  });

  // 9. Opening Stock Movements, Balances & Opening Finished Batch (Idempotent check)
  const adminUserId = users['USR-ADM-01'].id;
  const existingMovements = await prisma.stockMovement.count();
  if (existingMovements === 0) {
    let mvSeq = 1;
    for (const m of materialDefs) {
      const mat = materials[m.code];
      const baseUnitObj = unitDefs.find((u) => u.code === (m.code === 'MAT-OIL' ? 'litre' : m.code === 'MAT-POUCH-200' || m.code === 'MAT-CARTON-20' ? 'piece' : 'kg'));
      const totalVal = Number((m.openingQty * m.valuationRate).toFixed(2));
      await prisma.stockMovement.create({
        data: {
          movementNumber: `MOV-OPEN-${String(mvSeq++).padStart(4, '0')}`,
          itemCategory: m.materialType,
          materialId: mat.id,
          movementType: 'OPENING_STOCK',
          direction: 'IN',
          quantity: m.openingQty,
          baseUnit: baseUnitObj.code,
          unitRate: m.valuationRate,
          totalValue: totalVal,
          balanceAfter: m.openingQty,
          sourceDocType: 'OPENING_BALANCE',
          sourceDocId: mat.id,
          sourceDocRef: `OPEN-${m.code}`,
          description: `Opening stock for ${m.name}`,
          performedById: adminUserId,
        },
      });

      await prisma.inventoryBalance.create({
        data: {
          itemCategory: m.materialType,
          materialId: mat.id,
          baseUnit: baseUnitObj.code,
          physicalQty: m.openingQty,
          reservedQty: 0,
          avgValuationRate: m.valuationRate,
        },
      });
    }

    // Opening finished goods: Murukku 200 g = 50 packets (documented assumed valuation Rs.30.00/pkt)
    const now = new Date();
    const mfgDate = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
    const expiryDate = new Date(now.getTime() + 85 * 24 * 60 * 60 * 1000);

    const openBatch = await prisma.inventoryBatch.create({
      data: {
        batchNumber: 'BATCH-OPEN-MRK200',
        itemCategory: 'FINISHED_GOOD',
        productId: murukku.id,
        mfgDate,
        expiryDate,
        initialQty: 50,
        remainingQty: 50,
        unitCost: 30.0,
        isOpeningStock: true,
        isActive: true,
      },
    });

    await prisma.stockMovement.create({
      data: {
        movementNumber: `MOV-OPEN-${String(mvSeq++).padStart(4, '0')}`,
        itemCategory: 'FINISHED_GOOD',
        productId: murukku.id,
        batchId: openBatch.id,
        movementType: 'OPENING_STOCK',
        direction: 'IN',
        quantity: 50,
        baseUnit: 'packet',
        unitRate: 30.0,
        totalValue: 1500.0,
        balanceAfter: 50,
        sourceDocType: 'OPENING_BALANCE',
        sourceDocId: murukku.id,
        sourceDocRef: 'OPEN-PRD-MRK-200',
        description: 'Opening finished-goods stock for Murukku 200 g (assumed valuation Rs.30.00/pkt)',
        performedById: adminUserId,
      },
    });

    await prisma.inventoryBalance.create({
      data: {
        itemCategory: 'FINISHED_GOOD',
        productId: murukku.id,
        baseUnit: 'packet',
        physicalQty: 50,
        reservedQty: 0,
        avgValuationRate: 30.0,
      },
    });

    // Zero balances for additional products so stock summary stays consistent
    for (const p of [mixture, bananaChips]) {
      await prisma.inventoryBalance.create({
        data: {
          itemCategory: 'FINISHED_GOOD',
          productId: p.id,
          baseUnit: 'packet',
          physicalQty: 0,
          reservedQty: 0,
          avgValuationRate: 0,
        },
      });
    }
  }

  // 10. Settings
  const settingsDefs = [
    { key: 'factory_name', value: 'Kaveri Heritage Foods Pvt. Ltd. (Demo)', description: 'Registered demo factory legal name' },
    { key: 'factory_address', value: 'Plot 14, SIDCO Industrial Estate, Tiruchirappalli, Tamil Nadu - 620015', description: 'Factory address for GST invoices' },
    { key: 'factory_state', value: 'Tamil Nadu', description: 'Factory state name' },
    { key: 'factory_state_code', value: '33', description: 'GST State Code for place-of-supply calculation' },
    { key: 'factory_gstin', value: '33AABCF9999K1Z8', description: 'Demo GSTIN (non-production)' },
    { key: 'variance_tolerance_pct', value: '3', description: 'Default production consumption & yield variance tolerance %' },
    { key: 'near_expiry_days', value: '15', description: 'Threshold days before expiry to raise warning' },
  ];

  for (const s of settingsDefs) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value, description: s.description },
      create: s,
    });
  }

  console.log(`Seed complete. Primary BOM: ${bom.bomCode}`);
}

const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectRun) {
  seedDatabase()
    .catch((e) => {
      console.error('Seed error:', e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
