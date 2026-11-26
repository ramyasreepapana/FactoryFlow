# FactoryFlow – Automated Testing & Verification Report

## Test Execution Summary

```
✓ Unit Tests (Vitest):        11 Passed (100%)
✓ Integration Tests (Supertest): 8 Benchmark Steps Passed (100%)
✓ Frontend Build (Vite):       Passed with 0 errors
```

---

## 1. Unit Test Suite (`backend/tests/unit`)

Executed via `npm --workspace=backend run test:unit`:

1. **GST Calculation Engine (`gst.test.js`):**
   - Intra-state test (Tamil Nadu code 33 -> 33): 150 pkts @ Rs.50 = Taxable Rs.7,500; CGST 2.5% = Rs.187.50; SGST 2.5% = Rs.187.50; Total = Rs.7,875. **(PASS)**
   - Inter-state test (Tamil Nadu code 33 -> Karnataka code 29): 120 pkts @ Rs.50 = Taxable Rs.6,000; IGST 5.0% = Rs.300; Total = Rs.6,300. **(PASS)**

2. **Costing & Valuation Engine (`costing.test.js`):**
   - Weighted-average valuation rate test (100 kg @ Rs.42 + 60 kg @ Rs.45 = 160 kg @ Rs.43.125). **(PASS)**
   - Production costing test (Raw materials Rs.3,435 + Packaging Rs.620 + Labour Rs.1,200 + Gas Rs.600 = Total Rs.5,855; Cost per packet = Rs.31.14; Margin per packet = Rs.18.86; Margin % = 37.71%). **(PASS)**

3. **Variance Analysis Engine (`variance.test.js`):**
   - Oil consumption variance test (10 L planned vs 10.5 L actual = +5.0%, Flagged >3% tolerance). **(PASS)**
   - Yield variance test (200 pkts planned vs 188 actual = -6.0%, Flagged >3% tolerance). **(PASS)**
   - Tolerance boundary test (Flour 40 kg vs 40.5 kg = 1.25%, Unflagged within 3% tolerance). **(PASS)**

4. **Unit Conversion Engine (`unitConversion.test.js`):**
   - Weight conversion (2.5 kg -> 2500 g). **(PASS)**
   - Packaging conversion (9 cartons -> 180 packets at 20 pkts/carton). **(PASS)**
   - Cross-category conversion rejection (kg -> litre rejected with 400 Bad Request). **(PASS)**
   - Negative quantity prevention. **(PASS)**

---

## 2. Mandatory Benchmark Scenario Integration Tests (`backend/tests/integration/benchmark.test.js`)

Executed against the live PostgreSQL database instance:

- **Step 1:** Purchase 60 kg flour @ Rs.45/kg -> Total Rs.2,700, stock 160 kg, valuation Rs.43.125/kg. **(PASS)**
- **Step 2 & 3:** Production run Murukku 200 g -> Consumptions recorded, closing balances verified (Flour 120, Oil 19.5, Spice 3.8, Pouches 306, Cartons 21, FG 238), yield variance -6% flagged, oil variance +5% flagged. **(PASS)**
- **Step 4:** Salesman A places order for Retailer A (150 pkts -> Taxable Rs.7,500). Physical stock unchanged. **(PASS)**
- **Step 5:** Admin approves, raises intra-state GST invoice (CGST Rs.187.50, SGST Rs.187.50, Total Rs.7,875) & dispatches 150 pkts -> Finished goods stock drops to 88 pkts. **(PASS)**
- **Step 6:** Salesman B places order for Distributor B (120 pkts) -> Shortage of 32 packets flagged, approval blocked. **(PASS)**
- **Step 7:** Record payment of Rs.4,000 from Retailer A -> Total Rs.7,875, Paid Rs.4,000, Outstanding Rs.3,875. **(PASS)**
- **Step 8:** Add direct Labour (Rs.1,200) + Gas/Power (Rs.600) -> Total Cost Rs.5,855, Cost/Pkt Rs.31.14, Margin/Pkt Rs.18.86 (37.71%). **(PASS)**
- **Step 9:** Monthly reports verified (Sales register, GSTR-1/3B mapping, historical stock closing 88 pkts, variance report). **(PASS)**
