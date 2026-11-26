# FactoryFlow – System Design Note

**Project:** Order-to-Audit System for a Small Food Manufacturer  
**Target:** Centre for Digital Infrastructure, NIT Tiruchirappalli (Winter Internship 2026)  
**Author:** Full-Stack Candidate

---

## 1. High-Level Architecture & Domain Model

FactoryFlow connects the **Sales Loop** and **Production Loop** through a single unified PostgreSQL database and an immutable stock movement ledger:

```mermaid
flowchart LR
    subgraph Sales Loop
        A[Salesman Mobile Order] --> B[Admin Verification]
        B --> C[Stock Availability Check]
        C --> D[GST Tax Invoice]
        D --> E[FEFO Dispatch]
        E --> F[Payment Collection]
    end

    subgraph Inventory Ledger
        G[(StockMovement Ledger)]
        H[(InventoryBalance Cache)]
    end

    subgraph Production Loop
        I[Material Purchase] --> J[Weighted-Average Valuation]
        J --> K[BOM Recipe Scale]
        K --> L[Floor Production Run]
        L --> M[Actual Material Consumption]
        M --> N[Yield Variance & Costing]
    end

    E -->|Deducts FG Stock| G
    L -->|Consumes RM / Increases FG| G
    I -->|Increases RM Stock| G
    G --> H
    H -->|Available-to-Promise| C
```

---

## 2. Core Technical Decisions & Calculations

### 2.1 Immutable Stock Movement Ledger
Stock is never overwritten directly. Every physical inventory change generates an immutable `StockMovement` row inside an atomic database transaction with pessimistic row-locking (`SELECT ... FOR UPDATE`):
$$\text{Closing Balance} = \text{Opening Balance} + \sum \text{Receipts (IN)} - \sum \text{Issues (OUT)} \pm \text{Adjustments}$$
- **Physical vs Reserved Stock:** Approved orders place a reservation on finished-goods stock (`reservedQty`), reducing `availableQty = physicalQty - reservedQty`. Physical stock is decremented ONLY at **Dispatch**, preventing premature inventory shrinkage.
- **Reconciliation Invariant:** An automated reconciliation procedure verifies that `physicalQty` in the `InventoryBalance` cache exactly equals the sum of movements (`drift == 0`).

### 2.2 Moving Weighted-Average Valuation
Valuation rate updates whenever new materials are received:
$$\text{New Rate} = \frac{(\text{Existing Qty} \times \text{Existing Rate}) + (\text{Purchase Qty} \times \text{Purchase Rate})}{\text{Existing Qty} + \text{Purchase Qty}}$$
- Benchmark: $100\text{ kg @ Rs.}42 + 60\text{ kg @ Rs.}45 = 160\text{ kg @ Rs.}43.125/\text{kg}$.
- Production issue snapshots the valuation rate at the exact moment of issue, ensuring historical manufacturing costs never mutate when future purchases occur.

### 2.3 BOM Production Variance & Costing Engine
- **Variance Formula:**
  $$\text{Variance \%} = \frac{\text{Actual Qty} - \text{Planned Qty}}{\text{Planned Qty}} \times 100$$
  Configurable tolerance (default `3.00%`). Variances exceeding tolerance generate immediate alerts (e.g., Oil $+5.00\%$, Yield $-6.00\%$).
- **Manufacturing Costing:**
  $$\text{Total Cost} = \text{Raw Material Cost} + \text{Packaging Cost} + \text{Labour} + \text{Gas/Power} + \text{Overheads}$$
  $$\text{Cost/Packet} = \frac{\text{Total Cost}}{\text{Good Output Packets}} = \frac{\text{Rs.}5855}{188} = \text{Rs.}31.1436$$
  $$\text{Manufacturing Margin} = \text{Selling Price (Ex-GST)} - \text{Cost/Packet} = 50 - 31.1436 = \text{Rs.}18.8564\text{ (37.71\%)}$$

### 2.4 GST Invoicing & Place of Supply
- Tamil Nadu Factory (State Code `33`):
  - Customer in TN (`33`): Intra-state $\rightarrow$ $\text{CGST} = 2.5\%$, $\text{SGST} = 2.5\%$.
  - Customer in Karnataka (`29`): Inter-state $\rightarrow$ $\text{IGST} = 5.0\%$.
- Sequential financial-year invoice numbering (`INV/2026-27/0001`) with A4 PDFKit rendering and WhatsApp/Email sharing links.
