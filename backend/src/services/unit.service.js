import { d, round4, round6 } from '../utils/decimal.js';
import { BadRequestError } from '../utils/errors.js';

/**
 * Converts a quantity from one unit to another, enforcing measurement category compatibility.
 */
export function convertQuantity(quantity, fromUnit, toUnit, productPacketsPerCarton = null) {
  const qty = d(quantity);
  if (qty.lt(0)) {
    throw new BadRequestError('Quantity cannot be negative');
  }

  if (fromUnit.id === toUnit.id || fromUnit.code === toUnit.code) {
    return round6(qty);
  }

  if (fromUnit.category !== toUnit.category) {
    throw new BadRequestError(
      `Cannot convert incompatible units: ${fromUnit.code} (${fromUnit.category}) to ${toUnit.code} (${toUnit.category})`
    );
  }

  let fromFactor = d(fromUnit.baseFactor);
  let toFactor = d(toUnit.baseFactor);

  if (fromUnit.code === 'carton' && productPacketsPerCarton) {
    fromFactor = d(productPacketsPerCarton);
  }
  if (toUnit.code === 'carton' && productPacketsPerCarton) {
    toFactor = d(productPacketsPerCarton);
  }

  if (toFactor.lte(0)) {
    throw new BadRequestError('Target unit factor must be greater than zero');
  }

  return round6(qty.mul(fromFactor).div(toFactor));
}

export function convertUnitRate(ratePerFromUnit, fromUnit, toUnit, productPacketsPerCarton = null) {
  const factor = convertQuantity(1, fromUnit, toUnit, productPacketsPerCarton);
  if (factor.lte(0)) {
    throw new BadRequestError('Invalid unit conversion factor');
  }
  return round4(d(ratePerFromUnit).div(factor));
}
