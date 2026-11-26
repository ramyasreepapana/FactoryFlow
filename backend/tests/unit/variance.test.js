import { describe, expect, it } from 'vitest';
import {
  calculateConsumptionVariance,
  calculateYieldVariance,
} from '../../src/services/variance.service.js';

describe('Variance Analysis Engine', () => {
  it('correctly calculates oil consumption variance (+5%, flagged at 3% tolerance)', () => {
    const variance = calculateConsumptionVariance(10.0, 10.5, 3.0);
    expect(variance.plannedQty).toBe(10);
    expect(variance.actualQty).toBe(10.5);
    expect(variance.varianceQty).toBe(0.5);
    expect(variance.variancePct).toBe(5);
    expect(variance.varianceType).toBe('EXCESS_CONSUMPTION');
    expect(variance.isFlagged).toBe(true);
  });

  it('correctly calculates yield variance (188 good pkts vs 200 expected = -6%, flagged)', () => {
    const yieldVar = calculateYieldVariance(200, 188, 3.0);
    expect(yieldVar.plannedOutputQty).toBe(200);
    expect(yieldVar.actualOutputQty).toBe(188);
    expect(yieldVar.yieldVarianceQty).toBe(-12);
    expect(yieldVar.yieldVariancePct).toBe(-6);
    expect(yieldVar.status).toBe('REDUCED_YIELD');
    expect(yieldVar.isFlagged).toBe(true);
  });

  it('correctly treats variance within tolerance as unflagged', () => {
    const flourVar = calculateConsumptionVariance(40.0, 40.5, 3.0);
    // (0.5 / 40) * 100 = 1.25% <= 3.0%
    expect(flourVar.variancePct).toBe(1.25);
    expect(flourVar.isFlagged).toBe(false);
  });
});
