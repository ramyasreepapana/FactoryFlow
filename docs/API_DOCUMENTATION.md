# FactoryFlow – API Documentation & Specification

Base URL: `http://localhost:5000/api`

---

## 1. Authentication Endpoints

### `POST /auth/login`
- **Description:** Authenticate user and receive JWT token.
- **Body:**
  ```json
  { "email": "admin@factoryflow.local", "password": "Factory@123" }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Logged in successfully",
    "data": {
      "token": "eyJhbGciOi...",
      "user": { "id": 3, "code": "USR-ADM-01", "name": "Meenakshi Sundaram (Admin)", "role": "ADMIN" }
    }
  }
  ```

### `GET /auth/me`
- **Headers:** `Authorization: Bearer <token>`
- **Response (200 OK):** Current logged-in user profile.

---

## 2. Master Data Endpoints

- `GET /master/products`: List active products with selling prices and GST rates.
- `POST /master/products`: Create a product (ADMIN, OWNER).
- `GET /master/materials`: List raw and packaging materials with current valuation rates.
- `GET /master/customers`: List customers (filtered by assigned salesman for SALESMAN role).
- `GET /master/suppliers`: List raw material suppliers.
- `GET /master/boms`: List Bill of Materials and recipe ingredient versions.
- `POST /master/boms`: Create a new BOM version (ADMIN, PRODUCTION).

---

## 3. Inventory & Purchase Endpoints

### `POST /purchases`
- **Roles:** ADMIN, PRODUCTION, OWNER
- **Description:** Post a material purchase; atomically updates material stock, records `StockMovement`, and recalculates moving weighted-average valuation rate.
- **Body:**
  ```json
  {
    "supplierId": 1,
    "referenceNumber": "PO-2026-001",
    "items": [{ "materialId": 1, "quantity": 60, "unitRate": 45.0 }]
  }
  ```

### `GET /inventory/summary`
- **Description:** Returns current physical stock, reserved stock, available-to-promise stock, and low stock status for all items.

### `GET /inventory/ledger`
- **Description:** Query immutable stock movements ledger with source document traceability.

---

## 4. Production Floor Endpoints

### `POST /production/runs/preview`
- **Description:** Computes planned material & packaging requirements based on BOM batch scale and checks inventory availability.

### `POST /production/runs`
- **Roles:** PRODUCTION, ADMIN, OWNER
- **Description:** Post a production run; reduces raw materials, increases finished goods, records yield & consumption variances against 3% tolerance.

### `POST /production/runs/:id/overheads`
- **Description:** Records direct labour, power, gas costs and recalculates total manufacturing cost, cost per good packet, and margin.

### `GET /production/planning`
- **Description:** Compares pending order demand against physical finished goods stock and calculates suggested batch runs and required materials.

---

## 5. Sales, Invoicing & Dispatch Endpoints

### `POST /orders`
- **Roles:** SALESMAN, ADMIN, OWNER
- **Description:** Place a customer order. Does NOT reduce physical finished goods stock.

### `POST /orders/sync`
- **Description:** Idempotent batch upload for offline-queued orders stored in IndexedDB.

### `POST /orders/:id/approve`
- **Roles:** ADMIN, OWNER
- **Description:** Verifies stock coverage, detects shortages, and reserves finished goods.

### `POST /billing/invoices`
- **Roles:** ADMIN, OWNER
- **Description:** Generates GST tax invoice (Intra-state CGST+SGST vs Inter-state IGST) with sequential financial year numbering (`INV/2026-27/0001`).

### `GET /billing/invoices/:id/pdf`
- **Description:** Streams an official A4 GST tax invoice PDF.

### `POST /billing/dispatches`
- **Roles:** ADMIN, OWNER
- **Description:** Records dispatch, allocates FEFO inventory batches, and decrements physical finished goods stock.

### `POST /billing/payments`
- **Description:** Records full or partial customer payment against an invoice with overpayment protection.

---

## 6. Reporting & Analytics Endpoints

- `GET /reports/sales-register`: Invoiced sales registry (CSV, Excel).
- `GET /reports/gst-summary`: GSTR-1 and GSTR-3B mapped outward supply summary.
- `GET /reports/purchase-register`: Material purchases registry.
- `GET /reports/stock-summary`: Historical point-in-time stock balance.
- `GET /reports/production-variance`: Actual vs planned consumption and yield variance report.
- `GET /reports/audit-logs`: Immutable system activity trail.
- `GET /reports/tally-xml`: Tally ERP compatible XML export.
