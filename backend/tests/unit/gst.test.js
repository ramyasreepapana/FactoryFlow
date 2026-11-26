import { describe, expect, it } from 'vitest';
import { calculateGstBreakdown } from '../../src/services/gst.service.js';

describe('GST Calculation Engine', () => {
  it('correctly calculates intra-state GST (Tamil Nadu to Tamil Nadu: CGST 2.5% + SGST 2.5%)', () => {
    const result = calculateGstBreakdown({
      factoryStateCode: '33',
      customerStateCode: '33',
      items: [
        {
          quantity: 150,
          unitPrice: 50,
          gstRate: 5,
        },
      ],
    });

    expect(result.supplyType).toBe('INTRA_STATE');
    expect(result.taxableValue).toBe(7500);
    expect(result.cgstAmount).toBe(187.5);
    expect(result.sgstAmount).toBe(187.5);
    expect(result.igstAmount).toBe(0);
    expect(result.totalAmount).toBe(7875);
    expect(result.items[0].cgstRate).toBe(2.5);
    expect(result.items[0].sgstRate).toBe(2.5);
  });

  it('correctly calculates inter-state GST (Tamil Nadu to Karnataka: IGST 5%)', () => {
    const result = calculateGstBreakdown({
      factoryStateCode: '33',
      customerStateCode: '29',
      items: [
        {
          quantity: 120,
          unitPrice: 50,
          gstRate: 5,
        },
      ],
    });

    expect(result.supplyType).toBe('INTER_STATE');
    expect(result.taxableValue).toBe(6000);
    expect(result.cgstAmount).toBe(0);
    expect(result.sgstAmount).toBe(0);
    expect(result.igstAmount).toBe(300);
    expect(result.totalAmount).toBe(6300);
    expect(result.items[0].igstRate).toBe(5);
  });
});
