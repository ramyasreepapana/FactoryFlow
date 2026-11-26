# FactoryFlow – System Architecture

## 1. High-Level Architecture

FactoryFlow follows a clean **3-tier modular architecture** packaged in a monorepo (`frontend/`, `backend/`, `docs/`):

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    React 18 + Vite PWA (Frontend)                       │
│  Role Shells: Salesman (Mobile-first) | Admin | Production | Auditor    │
│  State: TanStack Query + React Hook Form + Zod + IndexedDB (Offline)    │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ HTTPS / REST JSON (+ JWT Bearer)
┌──────────────────────────────────▼──────────────────────────────────────┐
│                  Node.js + Express REST API (Backend)                   │
│  Middleware: Helmet, CORS, RateLimit, Auth (JWT), RBAC, Zod, Idempotency│
│  Routes → Controllers → Domain Services → Prisma Client (Transactions)  │
│  Engines: Ledger | UnitConv | Costing | Variance | GST | PDF/Excel/CSV  │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ Prisma ORM + SELECT FOR UPDATE
┌──────────────────────────────────▼──────────────────────────────────────┐
│                     PostgreSQL 16 (Relational DB)                       │
│  Master Data | StockMovement Ledger | InventoryBatch | ProductionRun    │
│  Orders | GST Invoices | Dispatches | Payments | CreditNotes | AuditLog │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Core Domain Architecture & Invariants

### 2.1 Ledger-First Inventory Engine (`inventory.service.js`)
- Every physical stock change MUST insert an immutable `StockMovement` row inside a `prisma.$transaction`.
- `InventoryBalance` acts as a row-locked reconciled cache (`physicalQty`, `reservedQty`, `avgValuationRate`) updated atomically inside the same transaction after acquiring a pessimistic row lock (`SELECT ... FOR UPDATE`).
- **Invariant:** `physicalQty = SUM(IN movements) - SUM(OUT movements)` and `physicalQty >= 0` (checked before every issue/dispatch).
- **Available-to-Promise (ATP):** `availableQty = physicalQty - reservedQty`.
- **Historical Stock Reports:** Computed directly by summing `StockMovement` rows where `transactionDate <= targetDate`.
- **Reconciliation Endpoint:** Recomputes balances from `StockMovement` and reports/repairs any drift (expected drift = `0`).

### 2.2 Unit Conversion (`unit.service.js`)
- Categories: `WEIGHT` (`g` base, `kg` = 1000 g), `VOLUME` (`ml` base, `l` = 1000 ml), `COUNT` (`piece` base, `packet` base, `carton` = product-configured `packetsPerCarton` packets).
- Material master stores `baseUnit` (used in stock ledger) and `purchaseUnit` with explicit `conversionFactor` (e.g., purchase in `kg`, store in `kg` or `g`; `1 kg = 1000 g`).
- Cross-category conversions (e.g., `kg` to `litre`) are rejected with `400 Bad Request`.
- All arithmetic uses `decimal.js` to avoid IEEE-754 floating-point drift.

### 2.3 Moving Weighted-Average Costing (`costing.service.js`)
- On **Purchase Receipt**:
  $$\text{New Avg Rate} = \frac{(\text{Existing Qty} \times \text{Existing Avg Rate}) + (\text{Receipt Qty} \times \text{Receipt Unit Cost})}{\text{Existing Qty} + \text{Receipt Qty}}$$
  Stored at `Decimal(14, 4)` precision.
- On **Production Issue**:
  The material's current `avgValuationRate` is snapshotted onto `ProductionConsumption.unitValuationRate` and `totalCost`. Future purchases never alter historical production costs.
- **Run Costing**:
  $$\text{Total Cost} = \text{Raw Material Cost} + \text{Packaging Cost} + \text{Labour} + \text{Power/Gas} + \text{Other Overheads}$$
  $$\text{Cost/Packet} = \frac{\text{Total Cost}}{\text{Good Packets Produced}}$$
  $$\text{Margin/Packet} = \text{Selling Price (ex-GST)} - \text{Cost/Packet}$$

### 2.4 BOM Versioning & Production Variance (`production.service.js`, `variance.service.js`)
- Each `BillOfMaterials` record is versioned (`version`, `effectiveFrom`, `isActive`).
- When a `ProductionRun` starts, it references the selected `bomId` and snapshots planned quantities (`plannedQty = bomItem.quantityPerBatch * batches`).
- Variance formula:
  $$\text{Variance \%} = \frac{\text{Actual Qty} - \text{Planned Qty}}{\text{Planned Qty}} \times 100$$
- Configurable threshold (`Settings.varianceTolerancePct`, default `3.00%`). If `|Variance %| > tolerance`, a `Notification` / variance flag is generated.

### 2.5 Sales, GST Billing, Dispatch & Payments
- **Order States:** `DRAFT` → `SUBMITTED` → `UNDER_REVIEW` → `APPROVED` (or `REJECTED` / `CANCELLED`) → `INVOICED` → `PARTIALLY_DISPATCHED` / `DISPATCHED`.
- **Tax Determination:** Compare `Factory.stateCode` (`33`, Tamil Nadu) against `Customer.stateCode` (place of supply).
  - Equal → `INTRA_STATE`: `CGST = gstRate / 2`, `SGST = gstRate / 2`, `IGST = 0`.
  - Different → `INTER_STATE`: `CGST = 0`, `SGST = 0`, `IGST = gstRate`.
- **Financial Year Numbering:** Indian FY (`April 1 – March 31`), e.g., `INV/2026-27/0001`, generated sequentially inside a locked `FinancialSequence` table row to prevent duplicates.
- **Dispatch (FEFO):** Allocates `InventoryBatch` rows ordered by `expiryDate ASC` (excluding expired batches where `expiryDate < today`), decrements batch `remainingQty`, creates `SALES_DISPATCH` `StockMovement`, decrements `physicalQty`, and releases `reservedQty`.
- **Receivables & Ageing:** `Outstanding = InvoiceTotal - ValidPayments - CreditNotes`. Ageing buckets calculated against `dueDate = invoiceDate + customer.creditDays`.

### 2.6 Security, Concurrency & Offline Sync
- JWT Bearer tokens (`jsonwebtoken`), bcrypt (`10` salt rounds), Helmet, strict CORS, `express-rate-limit` on `/api/auth/login`.
- Horizontal privilege isolation: `SALESMAN` queries filter `salesmanId = req.user.id` and `customer.assignedSalesmanId = req.user.id`.
- Idempotency: `clientSubmissionId` / `Idempotency-Key` unique index prevents double-posting purchases, production runs, offline orders, dispatches, and payments.
- Offline PWA: Frontend stores draft/pending orders in IndexedDB (`idb`) with UUID `clientSubmissionId` and automatically flushes queue when `navigator.onLine` / connectivity returns.
