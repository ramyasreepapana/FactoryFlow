# FactoryFlow – Integrated Manufacturing & Audit Management System

**Project Title:** Order-to-Audit System for a Small Food Manufacturer  
**Target Evaluation:** Centre for Digital Infrastructure, NIT Tiruchirappalli (Winter Internship Selection Assignment 2026)  
**Author:** Papana Ramya Sree

---

## 1. Executive Summary & Problem Overview

Small-scale packaged food manufacturers in South India (producing Murukku, Mixture, Banana Chips, and Sweets) currently suffer from operational fragmentation:
- Sales orders are received casually over phone calls or WhatsApp and retyped manually.
- Invoices are raised in standalone billing software while stock is recorded separately in paper ledgers.
- Recipe-based production yields and material wastages go unnoticed until month-end.
- Cost per packet remains unknown, making pricing decisions guesswork.
- Preparing monthly sales, stock, and GST audit reports requires days of manual compilation.

**FactoryFlow** integrates all these functions into a single system where every transaction is entered once at its source and automatically propagates into the stock ledger, production costing, and audit reports.

---

## 2. Core Workflows (The Two Interconnected Loops)

1. **The Sales Loop:**
   Salesman Order $\rightarrow$ Admin Verification $\rightarrow$ Stock Availability Check $\rightarrow$ Approval (Stock Reservation) $\rightarrow$ GST Tax Invoice $\rightarrow$ Dispatch (FEFO Deduction & Finished Goods Stock Reduction) $\rightarrow$ Customer Receivables $\rightarrow$ Payment Collection $\rightarrow$ Auditor Reports.

2. **The Production Loop:**
   Raw Material Purchase $\rightarrow$ Stock Receipt & Weighted-Average Valuation $\rightarrow$ BOM Recipe Scaling $\rightarrow$ Floor Production Run $\rightarrow$ Actual Material Consumption & Wastage $\rightarrow$ Finished Goods Output $\rightarrow$ Variance Analysis (3% Tolerance) $\rightarrow$ Manufacturing Costing $\rightarrow$ Auditor Reports.

Both loops meet at finished-goods stock and feed the monthly auditor reports.

---

## 3. Technology Stack & Justification

| Layer | Technologies | Justification |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, TanStack Query, React Hook Form, Zod, Lucide React, Recharts | Fast single-page application with responsive enterprise UI, offline IndexedDB support, and interactive charts. |
| **Backend** | Node.js, Express.js, Prisma ORM, JWT, bcryptjs, Zod, PDFKit, ExcelJS, csv-stringify | High-throughput asynchronous REST API with strict request validation, role authorization, and professional document export. |
| **Database** | PostgreSQL 16 (Relational DB) | ACID transaction guarantees (`prisma.$transaction`), row-level pessimistic locking (`SELECT ... FOR UPDATE`), decimal arithmetic without IEEE-754 drift, and foreign-key relational integrity. |
| **Testing** | Vitest, Supertest, Playwright | High-speed unit tests for financial/costing math and full end-to-end benchmark integration testing against live PostgreSQL storage. |
| **DevOps** | Docker, Docker Compose, embedded-postgres | Single-command deployment via Docker Compose or zero-friction local execution with embedded PostgreSQL. |

---

## 4. User Roles & Demo Credentials

FactoryFlow provides **1-Click Demo Logins** directly on the login screen (`/login`). All demo accounts use password: `Factory@123`.

| Role | Name | Email | Purpose / Responsibilities |
| :--- | :--- | :--- | :--- |
| **Factory Admin** | Meenakshi Sundaram | `admin@factoryflow.local` | Order approval, inline price/qty edits, GST invoice generation, dispatch management, customer payment receipts |
| **Field Salesman A** | Arjun | `salesman.a@factoryflow.local` | Mobile field order capture (<1 min), customer-wise sales (Assigned to Retailer A, Tamil Nadu) |
| **Field Salesman B** | Karthik | `salesman.b@factoryflow.local` | Field order capture (Assigned to Distributor B, Karnataka; shortage test) |
| **Production Supervisor** | Senthil Kumar | `supervisor@factoryflow.local` | Raw material purchases, BOM production runs, actual output/scrap entry, overhead allocation & costing |
| **Accountant / Auditor** | Lakshmi Narayanan | `auditor@factoryflow.local` | Strictly read-only access to all 19 financial reports, GSTR-1/3B summary, and immutable audit logs |
| **Factory Owner** | Raghavan Iyer | `owner@factoryflow.local` | Executive KPI dashboard, sales trends, inventory overview, manufacturing margin per packet, and variance alerts |

---

## 5. Mandatory Benchmark Scenario Results

The mandatory benchmark sequence was executed against live PostgreSQL database storage. Every check matches expected results exactly:

| Check Item | Benchmark Expected | FactoryFlow Actual Result | Status |
| :--- | :--- | :--- | :--- |
| **Step 1: Purchase** | 60 kg Flour @ Rs.45/kg -> Total Rs.2,700, Stock 160 kg, Rate Rs.43.125/kg | Total Rs.2,700, Stock 160 kg, Rate Rs.43.125/kg | **PASS** |
| **Step 2 & 3: Production Run** | Issue 40 kg flour, 10.5 L oil, 1.2 kg spice mix; Output: 188 good pkts, 6 damaged pouches, 9 cartons used | Consumptions recorded; Closing stock: Flour 120 kg, Oil 19.5 L, Spice 3.8 kg, Pouches 306 pcs, Cartons 21 pcs, Finished Goods 238 pkts | **PASS** |
| **Production Variances** | Yield Var: -6% (Flagged); Oil Var: +5% (Flagged) beyond 3% tolerance | Yield Var: -6.0% (Flagged); Oil Var: +5.0% (Flagged) | **PASS** |
| **Step 4: Customer Order** | Salesman A places order for Retailer A (150 pkts @ Rs.50 -> Taxable Rs.7,500) | Order recorded; Taxable Rs.7,500; Physical stock remains 238 pkts | **PASS** |
| **Step 5: GST Invoice & Dispatch** | Intra-state GST (CGST Rs.187.50 + SGST Rs.187.50 = Rs.7,875). Dispatch 150 pkts -> FG Stock 88 pkts | Intra-state CGST Rs.187.50, SGST Rs.187.50, Total Rs.7,875. FG stock drops to 88 pkts | **PASS** |
| **Step 6: Insufficient Stock** | Salesman B places order for Distributor B (120 pkts vs 88 available -> Shortage of 32 pkts flagged) | Shortage of 32 pkts flagged; approval & dispatch blocked; IGST 5% identified | **PASS** |
| **Step 7: Payment Collection** | Record payment of Rs.4,000 from Retailer A -> Outstanding Rs.3,875 | Paid Rs.4,000; Outstanding Rs.3,875 | **PASS** |
| **Step 8: Production Costing** | Add Labour Rs.1,200 + Gas/Power Rs.600 -> Total Cost Rs.5,855, Cost/Pkt Rs.31.14, Margin/Pkt Rs.18.86 (37.71%) | Total Cost Rs.5,855, Cost/Pkt Rs.31.1436, Margin Rs.18.8564 (37.71%) | **PASS** |
| **Step 9: Monthly Reports** | Sales register, GSTR-1/3B mapping, stock summary, variance reports reflect live transactions | Verified across all 19 reports and exportable to CSV/Excel/Tally | **PASS** |

See [`docs/BENCHMARK_RESULTS.md`](docs/BENCHMARK_RESULTS.md) for full detailed table.

---

## 6. Implemented Feature Tiers

### Must-Have Requirements (100% Complete)
- Secure login with 5 distinct user roles and backend role-authorization middleware.
- Master data management: Products, Raw Materials, Packaging Materials, Customers, Suppliers, and Versioned Bills of Materials.
- Mobile-first order capture for field salesmen (< 1 minute placement flow).
- Admin order verification with stock shortage warnings and inline price/quantity adjustments.
- GST-compliant tax invoices with financial year numbering (`INV/2026-27/0001`), A4 PDF download, and WhatsApp/Email sharing links.
- Recipe-based production engine that atomically consumes materials and increases finished goods.
- Planned vs actual consumption and yield variance calculation with 3% tolerance flagging.
- Ledger-based stock tracking (`Opening + Receipts - Issues = Closing`) with movement history.
- Sales register, purchase register, and stock summary exportable to CSV and Excel.

### Recommended Requirements (100% Complete)
- Purchase management with automatic moving weighted-average valuation rate updates.
- Customer payment recording against invoices with overpayment prevention.
- Receivables ageing analysis (Current, 1-30 days, 31-60 days, 61-90 days, 90+ days overdue).
- Manufacturing costing engine allocating direct labour, electricity, and gas/power per run.
- GST Outward Supply summary structured to map directly to GSTR-1 and GSTR-3B Table 3.1(a).
- Executive dashboard for Factory Owner with Recharts analytics and KPI summary cards.

### Stretch Goals (Bonus Features Implemented)
1. **Offline Order Capture with IndexedDB:** Field orders can be taken offline and automatically synchronize upon reconnection with idempotency checks.
2. **FEFO Batch Tracking & Expiry Alerts:** Production generates batch numbers (`BATCH-PRD-...`) with expiry dates, allocating earliest-expiring stock first and warning of near-expiry items.
3. **Production Planning from Pending Orders:** Compares unfulfilled customer order demand against physical finished goods stock and advises on the exact batch runs and raw materials required.
4. **Bilingual Floor Interface (English / தமிழ்):** Toggle interface language between English and Tamil for production staff.
5. **Tally ERP XML Export:** One-click export of sales vouchers formatted for Tally ERP XML import.
6. **Salesman GPS Visit Logging:** Field salesmen can check in with customer visit coordinates and notes.

---

## 7. Setup & Execution Instructions

### Prerequisites
- Node.js v18+ (tested on Node v20/v24)
- npm v9+

### Option A: Local Development (Single Command)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the embedded database, backend API, and frontend development server:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000/api`
   - Embedded PostgreSQL: `postgresql://factoryflow:factoryflow_dev_pwd@localhost:5432/factoryflow`

### Option B: Docker Compose
```bash
docker-compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000/api`

### Database Reset & Re-running the Benchmark
To reset the database to clean initial benchmark seed data:
```bash
npm --workspace=backend run db:reset
```

### Running Automated Tests
```bash
# Unit tests (Math, GST, Costing, Variance, Unit Conversion)
npm --workspace=backend run test:unit

# Benchmark end-to-end integration tests
npm --workspace=backend run test:integration
```

---

## 8. Known Limitations & Scope Boundaries
- **E-Way Bill & E-Invoice Integration:** In accordance with the assignment specifications, external paid NIC / GSTN API portals are simulated via compliant invoice data formats and GSTR-1/3B mapping rather than live government portal network requests.
- **Single Currency:** The current accounting ledger operates strictly in Indian Rupees (INR / Rs.) with standard Indian numbering formatting.
- **SMS Gateway:** Notification sharing defaults to direct WhatsApp Web and mailto protocols without requiring third-party paid SMS API subscriptions.

---

## 9. Project Documentation Links

- [Project Plan](docs/PROJECT_PLAN.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Design Note (≤ 2 Pages)](docs/DESIGN_NOTE.md)
- [Mandatory Benchmark Results](docs/BENCHMARK_RESULTS.md)
- [Demo Video Walkthrough Script](docs/DEMO_SCRIPT.md)
- [Interview & Viva Preparation Guide](docs/INTERVIEW_PREPARATION.md)
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Testing & Verification Report](docs/TESTING_REPORT.md)
- [Implementation Progress Tracker](docs/IMPLEMENTATION_PROGRESS.md)
