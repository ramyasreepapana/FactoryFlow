# FactoryFlow – Demo Video Script (Max 8 Minutes)

This script walks through the **mandatory Section 5 benchmark scenario** in exact sequence.

---

## Video Outline & Timeline

- **00:00 – 00:45 | Introduction & Architecture Overview**
  - Briefly introduce FactoryFlow: Integrated Order-to-Audit Management System for small food manufacturing.
  - Explain the 2 interconnected loops: Sales Loop and Production Loop converging on PostgreSQL stock ledger.
  - Highlight the 1-click evaluator login selector.

- **00:45 – 01:45 | Step 1: Material Purchase & Valuation Rate**
  - Log in as **Production Supervisor** (`supervisor@factoryflow.local`).
  - Navigate to **Production Floor** / Purchases.
  - Record purchase of **60 kg Flour at Rs.45/kg** from *Sri Cauvery Flour Mills*.
  - Show expected result: Total Purchase **Rs.2,700**, Flour Stock rises to **160 kg**, and moving weighted-average valuation adjusts to **Rs.43.125/kg** (`((100 × 42) + (60 × 45)) / 160`).

- **01:45 – 03:00 | Step 2 & 3: Production Run, Consumption & Output**
  - Click **Start Production Run** for *Murukku 200 g* (1 batch = 200 packets planned).
  - Show planned consumption: Flour 40 kg, Oil 10 L, Spices 1.2 kg, Pouches 200, Cartons 10.
  - Enter actual floor consumptions: Flour **40 kg**, Oil **10.5 L** (+0.5 L over), Spices **1.2 kg**.
  - Enter actual good output: **188 good packets**, **6 damaged pouches** (total 194 pouches used), and **9 cartons used**.
  - Click **Post Production Run**.
  - Show closing balances: Flour 120 kg, Oil 19.5 L, Spice mix 3.8 kg, Pouches 306, Cartons 21, Finished Goods **238 packets** (50 opening + 188).
  - Point out variance alerts: **Yield Variance -6% (Flagged)**, **Oil Consumption Variance +5% (Flagged)** beyond 3% tolerance.

- **03:00 – 04:15 | Step 4: Mobile Salesman Field Order**
  - Switch account: Log in as **Salesman A** (`salesman.a@factoryflow.local`).
  - Demonstrate mobile-first interface (< 1 minute flow).
  - Select *Retailer A (Tamil Nadu)*.
  - Add **150 packets** of *Murukku 200 g* @ Rs.50/packet.
  - Cart summary: Taxable Rs.7,500, Estimated GST Rs.375 (5%), Total Rs.7,875.
  - Click **Submit Order to Factory**.
  - Explain: Order submission creates an order record, but physical inventory remains 238 packets.

- **04:15 – 05:30 | Step 5: Admin Approval, GST Invoice & Dispatch**
  - Switch account: Log in as **Factory Admin** (`admin@factoryflow.local`).
  - Navigate to **Order Verification**: Show incoming order from Salesman A.
  - Stock check indicates 238 packets physical stock available (sufficient).
  - Click **Approve & Reserve Stock**.
  - Go to **GST Invoices** -> Click **Raise Invoice from Approved Order**.
  - Show generated tax invoice: Financial Year `INV/2026-27/0001`, Intra-state Tamil Nadu supply (`CGST 2.5% = Rs.187.50`, `SGST 2.5% = Rs.187.50`, `Total = Rs.7,875`).
  - Click **Download PDF** to show the professional A4 PDF invoice.
  - Navigate to **Dispatch** -> Record dispatch of the 150 packets.
  - Navigate to **Stock Summary**: Finished goods stock is now **88 packets** (`238 - 150`).

- **05:30 – 06:15 | Step 6: Insufficient Stock Detection**
  - Switch to **Salesman B** (`salesman.b@factoryflow.local`).
  - Place an order for *Distributor B (Karnataka)* for **120 packets**.
  - Log back in as **Admin**: Show incoming order with **Insufficient Stock Banner**.
  - Requested: 120 pkts, Available: 88 pkts, Shortage: **32 pkts flagged**.
  - Attempting to approve shows an explicit error and blocks dispatch. Note: Inter-state IGST 5% applies if invoiced.

- **06:15 – 07:00 | Step 7: Payment Collection & Outstanding**
  - Under **Payments & Receivables**, record a payment of **Rs.4,000** from *Retailer A*.
  - Show updated invoice balance: Total Rs.7,875 - Paid Rs.4,000 = **Outstanding Rs.3,875**.
  - View Receivables Ageing table showing the Rs.3,875 bucketed under Current dues.

- **07:00 – 07:30 | Step 8: Production Costing & Margins**
  - Return to **Production Floor** as **Production Supervisor**.
  - On the posted run, click **+ Add Overheads**.
  - Enter Labour: **Rs.1,200**, Gas & Power: **Rs.600**.
  - Show live costing results:
    - Actual Material Cost: Rs.3,435
    - Packaging Cost: Rs.620
    - Total Manufacturing Cost: **Rs.5,855**
    - Cost per packet: **Rs.31.14** (`5855 / 188`)
    - Manufacturing margin per packet: **Rs.18.86** (`50 - 31.14`)
    - Margin Percentage: **37.71%**

- **07:30 – 08:00 | Step 9: Auditor Reports & Conclusion**
  - Log in as **Auditor** (`auditor@factoryflow.local`).
  - Show **Sales Register** (Rs.7,875 total).
  - Show **GSTR-3B Summary Table 3.1(a)** (Taxable Rs.7,500, Central Tax Rs.187.50, State Tax Rs.187.50).
  - Demonstrate one-click **Excel**, **CSV**, and **Tally XML** exports.
  - Show the immutable **Audit Trail** capturing every user action.
  - Wrap up and conclude demo.
