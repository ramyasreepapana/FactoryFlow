import Decimal from 'decimal.js';

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export const d = (val) => {
  if (val === null || val === undefined || val === '') return new Decimal(0);
  return new Decimal(val.toString());
};

export const round2 = (val) => d(val).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
export const round3 = (val) => d(val).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
export const round4 = (val) => d(val).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
export const round6 = (val) => d(val).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);

export const toNumber = (val) => d(val).toNumber();
export const toFixed2 = (val) => round2(val).toFixed(2);
export const toFixed4 = (val) => round4(val).toFixed(4);

export const sumDecimals = (items, selector = (x) => x) =>
  items.reduce((acc, item) => acc.plus(d(selector(item))), new Decimal(0));

export { Decimal };
