# FactoryFlow – Interview Preparation & Viva Guide

This document prepares you for technical viva questions and the 30-minute live interview. All concepts are explained in clear, beginner-friendly terms.

---

## 1. Core Architectural Questions

### Q1: Why did you choose PostgreSQL over MongoDB for FactoryFlow?
**Answer:**
Food manufacturing and audit systems depend on strict transactional integrity (ACID guarantees). In our system, when a production run or dispatch occurs, multiple tables must update together: `StockMovement` must append, `InventoryBalance` must update, and `InventoryBatch` must decrement. If any step fails, everything must roll back. PostgreSQL provides atomic transactions (`prisma.$transaction`), row-level locking (`SELECT ... FOR UPDATE`), decimal types without floating-point drift, and foreign-key relational integrity that prevents orphaned records.

### Q2: Why did you use an immutable stock movement ledger instead of directly updating stock quantities?
**Answer:**
Directly overwriting an inventory number (`UPDATE product SET stock = 88`) destroys history. An auditor cannot verify how that number was reached or detect pilferage, theft, or data corruption.
In FactoryFlow:
$$\text{Current Stock} = \text{Opening Balance} + \sum \text{Receipts} - \sum \text{Issues} \pm \text{Adjustments}$$
Every single change is an immutable `StockMovement` row linking back to its source document (PO, Production Run, Invoice, or Credit Note). We can compute point-in-time stock for any date in the past, and our reconciliation endpoint verifies that cached balances match the ledger sum.

### Q3: Why is weighted-average costing preferred over FIFO or Last Price?
**Answer:**
In small food manufacturing, raw materials like flour and oil are bought in frequent batches at fluctuating market prices and stored in common silos or drums.
- **Last Price** is misleading because a single small expensive purchase would artificially inflate the cost of all existing stock.
- **FIFO** requires granular lot tracking that is often impractical on a small food factory floor.
- **Moving Weighted-Average** smooths out price fluctuations and reflects the true blended asset valuation:
$$\text{New Rate} = \frac{(\text{Existing Qty} \times \text{Existing Rate}) + (\text{Purchase Qty} \times \text{Purchase Rate})}{\text{Total New Qty}}$$
Furthermore, when materials are issued to production, the rate is snapshotted immediately, so future purchases never mutate historical batch costs.

### Q4: How does FactoryFlow handle race conditions and concurrent stock updates?
**Answer:**
We use PostgreSQL **pessimistic row-level locking**:
Inside `prisma.$transaction`, before reading or updating an item's balance, we execute:
```sql
SELECT * FROM "InventoryBalance" WHERE "productId" = 1 FOR UPDATE;
```
If two salesmen submit orders or dispatches at the exact same millisecond, PostgreSQL forces the second transaction to wait until the first commits. This prevents the "double-spend" problem where available stock drops below zero.

### Q5: How is GST calculated for intra-state vs inter-state supplies?
**Answer:**
The system compares the factory's GST state code (Tamil Nadu = `33`) with the customer's state code (place of supply):
- **Intra-state (`factoryStateCode === customerStateCode`):** The GST rate (e.g., 5%) is split equally into **CGST 2.5%** and **SGST 2.5%**, with **IGST = 0**.
- **Inter-state (`factoryStateCode !== customerStateCode`):** Central and State taxes are 0, and the full tax is charged as **IGST 5.0%**.
All monetary arithmetic uses `decimal.js` with `ROUND_HALF_UP` to two decimal places (`Rs.0.01`).

### Q6: How does offline order synchronization work for field salesmen?
**Answer:**
Field salesmen often visit wholesale markets in basements with weak cell networks.
1. When offline, orders are stored in the browser's **IndexedDB** using the `idb` library.
2. A client-generated UUID (`clientSubmissionId`) is attached to each order.
3. When connectivity returns (`window.addEventListener('online')`), the queue is automatically transmitted to `/api/orders/sync`.
4. The backend checks `clientSubmissionId` against a unique database constraint. If an order was already received, it acknowledges it idempotently without creating a duplicate order.

---

## 2. Live Coding Modification: Adding a 500 g Pack Size Sharing the Same Recipe

Shortlisted candidates are asked to make a small change live. A common request is:
*"Add a second pack size of Murukku 500 g sharing the same BOM recipe."*

### Step-by-Step Live Implementation Guide:

1. **Add the 500 g Product:**
   In `backend/prisma/seed.js` (or via the Admin UI at `/master`):
   ```javascript
   const murukku500 = await prisma.product.create({
     data: {
       code: 'PRD-MRK-500',
       name: 'Murukku 500 g',
       sku: 'MRK-500G',
       category: 'Savouries',
       packSizeValue: 500,
       packSizeUnit: 'g',
       packetsPerCarton: 10, // holds 10 packets per carton
       sellingPrice: 120.0,
       hsnCode: '21069099',
       gstRate: 5.0,
       reorderLevel: 25,
       shelfLifeDays: 90,
     },
   });
   ```

2. **Share the BOM Recipe Scaled for 500 g:**
   The standard recipe uses 40 kg flour for 200 packets of 200 g (total batch weight = 40 kg finished snack).
   For 500 g packets, the same 40 kg batch yields:
   $$200 \times \left(\frac{200\text{ g}}{500\text{ g}}\right) = 80\text{ packets}$$
   Create the shared recipe with `expectedOutputQty: 80`:
   ```javascript
   await prisma.billOfMaterials.create({
     data: {
       bomCode: 'BOM-MRK500-V1',
       productId: murukku500.id,
       version: 1,
       standardBatchSize: 1,
       expectedOutputQty: 80, // 80 packets of 500 g per batch
       items: {
         create: [
           { materialId: flourId, standardQty: 40, unitId: kgUnitId },
           { materialId: oilId, standardQty: 10, unitId: litreUnitId },
           { materialId: spiceId, standardQty: 1.2, unitId: kgUnitId },
           { materialId: pouch500Id, standardQty: 80, unitId: pieceUnitId },
           { materialId: carton10Id, standardQty: 8, unitId: pieceUnitId }, // 8 cartons × 10 pkts = 80
         ],
       },
     },
   });
   ```

3. **Verify:**
   When the production supervisor starts a 1-batch run for *Murukku 500 g*, the system calculates the exact same flour (40 kg) and oil (10 L) requirements, while planning 80 pouches and 8 cartons, and costing per packet adapts automatically to `Rs.5855 / 80 = Rs.73.19/packet`!
