import { describe, expect, it } from 'vitest';
import { convertQuantity } from '../../src/services/unit.service.js';

describe('Unit Conversion Engine', () => {
  const kgUnit = { id: 2, code: 'kg', category: 'WEIGHT', baseFactor: 1000 };
  const gUnit = { id: 1, code: 'g', category: 'WEIGHT', baseFactor: 1 };
  const cartonUnit = { id: 7, code: 'carton', category: 'COUNT', baseFactor: 20 };
  const packetUnit = { id: 6, code: 'packet', category: 'COUNT', baseFactor: 1 };
  const litreUnit = { id: 4, code: 'litre', category: 'VOLUME', baseFactor: 1000 };

  it('converts kilograms to grams correctly', () => {
    const grams = convertQuantity(2.5, kgUnit, gUnit);
    expect(grams.toNumber()).toBe(2500);
  });

  it('converts cartons to packets with product-specific packet count', () => {
    const packets = convertQuantity(9, cartonUnit, packetUnit, 20);
    expect(packets.toNumber()).toBe(180);
  });

  it('rejects incompatible measurement categories (e.g., kg to litre)', () => {
    expect(() => convertQuantity(5, kgUnit, litreUnit)).toThrow(/incompatible/i);
  });

  it('rejects negative quantities', () => {
    expect(() => convertQuantity(-1, kgUnit, gUnit)).toThrow(/negative/i);
  });
});
