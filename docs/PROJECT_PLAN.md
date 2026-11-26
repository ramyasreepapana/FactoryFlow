# FactoryFlow – Project Plan

**Project:** Order-to-Audit System for a Small Food Manufacturer  
**Application Name:** FactoryFlow – Integrated Manufacturing and Audit Management System  
**Target Evaluation:** Winter Internship Selection Assignment, Centre for Digital Infrastructure, NIT Tiruchirappalli

---

## 1. Extracted Requirements Summary

### Core Business Loops
1. **Sales Loop:** Salesman Order → Admin Verification & Stock Check → Approval (Stock Reservation) → GST Tax Invoice → Dispatch (FEFO Batch Deduction & Stock Reduction) → Customer Receivables → Payment Collection → Audit & Monthly Reports.
2. **Production Loop:** Raw/Packaging Material Purchase → Stock Receipt & Moving Weighted-Average Valuation → BOM-Based Production Run → Actual Material Consumption & Good/Scrap Output → Inventory Ledger Updates → Variance Analysis (3% Tolerance) → Costing Engine (Cost/Packet & Margin) → Audit & Monthly Reports.
3. **Convergence:** Both loops share the same PostgreSQL transactional database, `StockMovement` ledger, `InventoryBalance` reconciled cache, and `InventoryBatch` FEFO tracking.

### User Roles & Access Boundaries
- **Salesman (`SALESMAN`):** Mobile-first field order entry, offline IndexedDB order queue + auto-sync, assigned customer list, order tracking, customer-wise sales, visit/route log (stretch). Cannot see other salesmen's orders or factory costing/admin screens.
- **Factory Admin (`ADMIN`):** Desktop dashboard, incoming orders, edit qty/price before approval (audited), stock availability & shortage detection, order approval/rejection, GST invoice generation (CGST/SGST vs IGST, FY numbering), PDF/WhatsApp/Email share, dispatch management, payment recording, credit notes, master data management.
- **Production Supervisor (`PRODUCTION`):** Desktop/tablet floor dashboard (English/Tamil toggle), raw/packaging stock view, purchase receipts, BOM management, production run workflow, variance alerts, overhead entry (post-run supported), costing per packet, production planning from pending orders.
- **Accountant / Auditor (`AUDITOR`):** Strictly read-only access across all 19 financial/operational reports, CSV/Excel/PDF/Tally exports, and immutable audit trail logs. All mutating endpoints return `403 Forbidden`.
- **Owner (`OWNER`):** Executive dashboard across desktop & mobile—today's orders/sales, monthly sales, pending approvals, raw/packaging/FG stock & low-stock alerts, production performance & variance alerts, manufacturing cost & margin per product, receivables & collection trends.

### Key Non-Functional & Technical Constraints
- Ledger-driven inventory (`Opening + Receipts - Issues - Sales ± Adjustments = Closing`), never silently overwritten.
- Precise decimal arithmetic (`Decimal` in PostgreSQL/Prisma + `decimal.js` in Node.js) for quantities, weighted-average rates (`4`–`6` decimal precision), and money (paisa/2-decimal rounding policy).
- Idempotency keys / client submission IDs + DB row-level locking (`SELECT ... FOR UPDATE`) inside `prisma.$transaction` to prevent duplicate postings and race conditions.
- Immutable posted invoices (cancelled only via Credit Note) and immutable posted stock movements (corrected only via Reversal / Stock Adjustment).
- Single-command reproducible local setup + resettable clean benchmark seed.

---

## 2. Ambiguities & Documented Assumptions

1. **Opening Finished Goods Valuation:** The benchmark specifies 50 packets of opening finished `Murukku 200 g` without a cost figure. We assume an opening finished-goods valuation of `₹30.00/packet` (₹1,500.00 total) for opening stock valuation reports, while production run costing calculates the new batch's exact cost (`₹31.14/packet`) independently from actual material issues and overheads.
2. **Cartons Consumed in Step 3:** 188 good packets at 20 packets/carton equals 9 full cartons (180 packets) + 8 loose/partial packets. The supervisor records `9` cartons actually used; variance is `(9 - 10) / 10 = -10%` (reduced consumption vs 10 planned cartons).
3. **Variance Alert Rule:** Tolerance defaults to `3.00%` (configurable in `Settings`). Both excess consumption (`> +3%`) and yield shortfall (`< -3%`) or any `|variance%| > 3%` are flagged with descriptive classification (`EXCESS_CONSUMPTION`, `REDUCED_CONSUMPTION`, `REDUCED_YIELD`, `EXCESS_YIELD`, `WITHIN_TOLERANCE`). Note: Pouches variance `(194 - 200) / 200 = -3.00%` is exactly at the 3% boundary (`|-3| > 3` is false → `WITHIN_TOLERANCE`).
4. **Post-Run Overhead Addition (Benchmark Step 8):** In the benchmark sequence, production output is recorded in Step 3, and labour (₹1,200) + gas/power (₹600) are added in Step 8. The system allows recording overheads both during production posting AND adding/updating overheads on a posted run (within an audited transaction that recalculates run cost/packet and margin and writes an `AuditLog` entry).
5. **Stock Reservation vs Physical Deduction:** Approving an order (`APPROVED` / `INVOICED`) reserves finished-goods stock (`reservedQty`), reducing `availableToPromise = physicalQty - reservedQty`. Physical stock (`physicalQty`) is deducted only at **Dispatch**, at which point `reservedQty` is released.
6. **Tax & Rounding Policy:** Monetary line items and GST components (CGST, SGST, IGST) are computed using `decimal.js` with `ROUND_HALF_UP` to 2 decimal places (`₹0.01`). Material valuation rates retain `4` decimal places (`₹0.0001`, e.g., `43.1250`).
7. **Opening Stock Batches (FEFO):** Opening finished-goods stock (`50 packets`) is seeded as batch `BATCH-OPEN-MRK200` with manufacturing date 5 days before seed and expiry date +90 days (shelf life 90 days) so FEFO dispatch works immediately out of the box.
8. **PostgreSQL Execution Environment:** Primary deployment uses Docker Compose + PostgreSQL 16. For environments without Docker or system PostgreSQL installed, a built-in `embedded-postgres` script is also provided for zero-friction local execution and automated integration/E2E testing.

---

## 3. Phased Implementation Plan

- **Phase 1:** Requirement analysis, assumptions, `PROJECT_PLAN.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PROGRESS.md`.
- **Phase 2:** Monorepo initialization (`backend/`, `frontend/`, root workspace), ESLint/Prettier, Docker Compose, Prisma schema & initial migration, seed script with clean benchmark master data & opening balances.
- **Phase 3:** Authentication (JWT + bcrypt, rate limiting, Helmet, CORS), RBAC middleware, horizontal privilege checks, centralized error handling, Auth UI & role-based layouts.
- **Phase 4:** Master data APIs & UI (Products, Materials, Customers, Suppliers, BOMs with immutable versioning, Unit Conversions).
- **Phase 5:** Stock Ledger Engine (derived/reconciled balances, atomic transactions, negative-stock prevention, idempotency, FEFO batches, stock adjustments/reversals) & Purchase Management (weighted-average valuation updates).
- **Phase 6:** BOM & Production Engine (batch scaling, planned material calculation, availability check, actual consumption & wastage entry, atomic posting, draft editing & reversal).
- **Phase 7:** Variance Analysis Engine (configurable 3% tolerance, alert generation) & Costing Engine (material cost snapshot at issue rate, direct overheads, cost/packet, margin/packet & %).
- **Phase 8:** Salesman Order Management (mobile-first <1-minute flow, customer/product search, cart, tax preview, order history) + Offline IndexedDB queue & auto-sync.
- **Phase 9:** Admin Order Approval (inline qty/price edits with audit diff, shortage detection, reservation) & GST Invoice Engine (CGST/SGST vs IGST, FY numbering `INV/2026-27/0001`, A4 PDF via PDFKit, WhatsApp/Email share, Credit Notes).
- **Phase 10:** Dispatch Management (FEFO batch deduction, ledger posting, reservation release) & Payments/Receivables (partial/full payments, overpayment prevention, ageing buckets).
- **Phase 11:** Reporting Center (all 19 reports, date filters, historical point-in-time stock balances, CSV/ExcelJS/PDFKit exports, GSTR-1/3B mapping) & Audit Trail UI.
- **Phase 12:** Stretch features (Production planning from pending orders, low-stock notification center, batch/expiry FEFO warnings, English/Tamil production UI toggle, Tally XML export, mock e-Invoice/e-Way Bill JSON, salesman GPS visit log).
- **Phase 13:** UI/UX polish, Recharts executive & operational analytics, empty/loading/error states, mobile responsiveness verification.
- **Phase 14:** Unit tests (Vitest), API integration & concurrency tests (Supertest), E2E & full benchmark scenario verification (Playwright).
- **Phase 15:** `README.md`, `DESIGN_NOTE.md` (≤2 pages), `BENCHMARK_RESULTS.md`, `DEMO_SCRIPT.md`, `INTERVIEW_PREPARATION.md`, `TESTING_REPORT.md`, `API_DOCUMENTATION.md` + OpenAPI spec, clean git commits, final validation.
