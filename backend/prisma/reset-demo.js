import { PrismaClient } from '@prisma/client';
import { seedDatabase } from './seed.js';

const prisma = new PrismaClient();

export async function resetDemoDatabase() {
  console.log('Resetting FactoryFlow database to clean benchmark initial state...');

  await prisma.$transaction([
    prisma.salesmanVisit.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.creditNote.deleteMany(),
    prisma.dispatchItem.deleteMany(),
    prisma.dispatch.deleteMany(),
    prisma.invoiceItem.deleteMany(),
    prisma.invoice.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.stockMovement.deleteMany(),
    prisma.inventoryBatch.deleteMany(),
    prisma.inventoryBalance.deleteMany(),
    prisma.productionOverhead.deleteMany(),
    prisma.productionOutput.deleteMany(),
    prisma.productionConsumption.deleteMany(),
    prisma.productionRun.deleteMany(),
    prisma.purchaseItem.deleteMany(),
    prisma.purchase.deleteMany(),
    prisma.financialSequence.deleteMany(),
    prisma.bOMItem.deleteMany(),
    prisma.billOfMaterials.deleteMany(),
    prisma.unitConversion.deleteMany(),
    prisma.material.deleteMany(),
    prisma.product.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.supplier.deleteMany(),
  ]);

  await seedDatabase();
  console.log('Demo reset finished cleanly.');
}

const isDirectRun = process.argv[1] && process.argv[1].endsWith('reset-demo.js');
if (isDirectRun) {
  resetDemoDatabase()
    .catch((err) => {
      console.error('Reset failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
