import { d, round2 } from '../utils/decimal.js';

/**
 * Computes GST breakdown (CGST+SGST for intra-state, IGST for inter-state) using exact decimal arithmetic.
 */
export function calculateGstBreakdown({ factoryStateCode = '33', customerStateCode, items }) {
  const isIntraState = String(factoryStateCode).trim() === String(customerStateCode).trim();
  const supplyType = isIntraState ? 'INTRA_STATE' : 'INTER_STATE';

  let totalTaxable = d(0);
  let totalCgst = d(0);
  let totalSgst = d(0);
  let totalIgst = d(0);

  const computedItems = items.map((item) => {
    const qty = d(item.quantity);
    const price = d(item.unitPrice);
    const gstRate = d(item.gstRate);

    const taxableValue = round2(qty.mul(price));

    let cgstRate = d(0);
    let sgstRate = d(0);
    let igstRate = d(0);
    let cgstAmount = d(0);
    let sgstAmount = d(0);
    let igstAmount = d(0);

    if (isIntraState) {
      cgstRate = gstRate.div(2);
      sgstRate = gstRate.div(2);
      cgstAmount = round2(taxableValue.mul(cgstRate).div(100));
      sgstAmount = round2(taxableValue.mul(sgstRate).div(100));
    } else {
      igstRate = gstRate;
      igstAmount = round2(taxableValue.mul(igstRate).div(100));
    }

    const lineTotal = round2(taxableValue.plus(cgstAmount).plus(sgstAmount).plus(igstAmount));

    totalTaxable = totalTaxable.plus(taxableValue);
    totalCgst = totalCgst.plus(cgstAmount);
    totalSgst = totalSgst.plus(sgstAmount);
    totalIgst = totalIgst.plus(igstAmount);

    return {
      ...item,
      taxableValue: taxableValue.toNumber(),
      cgstRate: cgstRate.toNumber(),
      cgstAmount: cgstAmount.toNumber(),
      sgstRate: sgstRate.toNumber(),
      sgstAmount: sgstAmount.toNumber(),
      igstRate: igstRate.toNumber(),
      igstAmount: igstAmount.toNumber(),
      lineTotal: lineTotal.toNumber(),
    };
  });

  const grandTotal = round2(totalTaxable.plus(totalCgst).plus(totalSgst).plus(totalIgst));

  return {
    supplyType,
    taxableValue: round2(totalTaxable).toNumber(),
    cgstAmount: round2(totalCgst).toNumber(),
    sgstAmount: round2(totalSgst).toNumber(),
    igstAmount: round2(totalIgst).toNumber(),
    totalAmount: grandTotal.toNumber(),
    items: computedItems,
  };
}
