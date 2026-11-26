import { describe, expect, it } from 'vitest';
import {
  calculateProductionCosting,
  calculateWeightedAverageRate,
} from '../../src/services/costing.service.js';

describe('Costing and Valuation Engine', () => {
  it('correctly computes moving weighted-average valuation rate (Benchmark Step 1: 100 kg @ 42 + 60 kg @ 45 = 160 kg @ 43.125)', () => {
    const newRate = calculateWeightedAverageRate(100, 42.0, 60, 45.0);
    expect(newRate.toNumber()).toBe(43.125);
  });

  it('correctly calculates manufacturing cost per packet and margin (Benchmark Step 8)', () => {
    // Flour: 40 * 43.125 = 1725
    // Oil: 10.5 * 140 = 1470
    // Spices: 1.2 * 200 = 240
    // Pouches: 194 * 2.5 = 485
    // Cartons: 9 * 15 = 135
    // Raw material cost = 1725 + 1470 + 240 = 3435
    // Packaging cost = 485 + 135 = 620
    // Labour: 1200
    // Gas/Power: 600
    // Total manufacturing cost = 3435 + 620 + 1200 + 600 = 5855
    const costing = calculateProductionCosting({
      rawMaterialCost: 3435,
      packagingCost: 620,
      labourCost: 1200,
      electricityCost: 0,
      gasCost: 600,
      actualGoodOutputQty: 188,
      sellingPriceExGst: 50.0,
    });

    expect(costing.totalManufacturingCost).toBe(5855);
    // 5855 / 188 = 31.143617... -> 31.1436 (4 decimals) / 31.14 (2 decimals)
    expect(costing.costPerPacketRounded).toBe(31.14);
    expect(costing.marginPerPacket).toBe(18.86);
    // (18.85638... / 50) * 100 = 37.7127... -> 37.71%
    expect(costing.marginPct).toBe(37.71);
  });
});
