import { d, round2, round4 } from '../utils/decimal.js';
import { BadRequestError } from '../utils/errors.js';

/**
 * Moving Weighted-Average Valuation Rate:
 * ((existingQty * existingAvgRate) + (addedQty * purchaseRate)) / (existingQty + addedQty)
 */
export function calculateWeightedAverageRate(existingQty, existingAvgRate, addedQty, purchaseRate) {
  const exQty = d(existingQty);
  const exRate = d(existingAvgRate);
  const addQty = d(addedQty);
  const addRate = d(purchaseRate);

  if (addQty.lt(0) || addRate.lt(0)) {
    throw new BadRequestError('Purchase quantity and rate cannot be negative');
  }

  const newTotalQty = exQty.plus(addQty);
  if (newTotalQty.lte(0)) {
    return round4(addRate);
  }

  // Guard against negative existing value if stock was zero
  const safeExQty = exQty.lt(0) ? d(0) : exQty;
  const totalValue = safeExQty.mul(exRate).plus(addQty.mul(addRate));
  return round4(totalValue.div(safeExQty.plus(addQty)));
}

/**
 * Computes total manufacturing cost, cost per good packet, and manufacturing margin.
 */
export function calculateProductionCosting({
  rawMaterialCost = 0,
  packagingCost = 0,
  labourCost = 0,
  electricityCost = 0,
  gasCost = 0,
  otherOverheadCost = 0,
  actualGoodOutputQty = 0,
  sellingPriceExGst = 0,
}) {
  const raw = round2(rawMaterialCost);
  const pkg = round2(packagingCost);
  const labour = round2(labourCost);
  const elec = round2(electricityCost);
  const gas = round2(gasCost);
  const other = round2(otherOverheadCost);

  const totalManufacturingCost = round2(raw.plus(pkg).plus(labour).plus(elec).plus(gas).plus(other));
  const goodQty = d(actualGoodOutputQty);
  const sellingPrice = d(sellingPriceExGst);

  if (goodQty.lte(0)) {
    return {
      rawMaterialCost: raw.toNumber(),
      packagingCost: pkg.toNumber(),
      labourCost: labour.toNumber(),
      electricityCost: elec.toNumber(),
      gasCost: gas.toNumber(),
      otherOverheadCost: other.toNumber(),
      totalManufacturingCost: totalManufacturingCost.toNumber(),
      costPerPacket: 0,
      costPerPacketRounded: 0,
      marginPerPacket: 0,
      marginPct: 0,
    };
  }

  const exactCostPerPacket = totalManufacturingCost.div(goodQty);
  const costPerPacket = round4(exactCostPerPacket);
  const costPerPacketRounded = round2(exactCostPerPacket);
  const exactMarginPerPacket = sellingPrice.minus(exactCostPerPacket);
  const marginPerPacket = round2(exactMarginPerPacket);
  const marginPct = sellingPrice.gt(0)
    ? round2(exactMarginPerPacket.div(sellingPrice).mul(100))
    : d(0);

  return {
    rawMaterialCost: raw.toNumber(),
    packagingCost: pkg.toNumber(),
    labourCost: labour.toNumber(),
    electricityCost: elec.toNumber(),
    gasCost: gas.toNumber(),
    otherOverheadCost: other.toNumber(),
    totalManufacturingCost: totalManufacturingCost.toNumber(),
    costPerPacket: costPerPacket.toNumber(),
    costPerPacketRounded: costPerPacketRounded.toNumber(),
    marginPerPacket: marginPerPacket.toNumber(),
    marginPct: marginPct.toNumber(),
  };
}
