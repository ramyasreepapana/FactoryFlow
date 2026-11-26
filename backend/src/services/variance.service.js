import { d, round2, round4 } from '../utils/decimal.js';

/**
 * Calculates consumption variance: ((Actual - Planned) / Planned) * 100
 */
export function calculateConsumptionVariance(plannedQty, actualQty, tolerancePct = 3) {
  const planned = d(plannedQty);
  const actual = d(actualQty);
  const tol = d(tolerancePct);
  const diff = round4(actual.minus(planned));

  if (planned.eq(0)) {
    const isFlagged = actual.gt(0);
    return {
      plannedQty: 0,
      actualQty: round4(actual).toNumber(),
      varianceQty: diff.toNumber(),
      variancePct: 0,
      varianceType: actual.gt(0) ? 'EXCESS_CONSUMPTION' : 'WITHIN_TOLERANCE',
      isFlagged,
    };
  }

  const pct = round2(diff.div(planned).mul(100));
  const isFlagged = pct.abs().gt(tol);

  let varianceType = 'WITHIN_TOLERANCE';
  if (isFlagged) {
    varianceType = pct.gt(0) ? 'EXCESS_CONSUMPTION' : 'REDUCED_CONSUMPTION';
  }

  return {
    plannedQty: round4(planned).toNumber(),
    actualQty: round4(actual).toNumber(),
    varianceQty: diff.toNumber(),
    variancePct: pct.toNumber(),
    varianceType,
    isFlagged,
  };
}

/**
 * Calculates finished-goods yield variance: ((ActualOutput - PlannedOutput) / PlannedOutput) * 100
 */
export function calculateYieldVariance(plannedOutputQty, actualOutputQty, tolerancePct = 3) {
  const planned = d(plannedOutputQty);
  const actual = d(actualOutputQty);
  const tol = d(tolerancePct);
  const diff = round4(actual.minus(planned));

  if (planned.eq(0)) {
    return {
      plannedOutputQty: 0,
      actualOutputQty: round4(actual).toNumber(),
      yieldVarianceQty: diff.toNumber(),
      yieldVariancePct: 0,
      status: 'WITHIN_TOLERANCE',
      isFlagged: false,
    };
  }

  const pct = round2(diff.div(planned).mul(100));
  const isFlagged = pct.abs().gt(tol);

  let status = 'WITHIN_TOLERANCE';
  if (isFlagged) {
    status = pct.lt(0) ? 'REDUCED_YIELD' : 'EXCESS_YIELD';
  }

  return {
    plannedOutputQty: round4(planned).toNumber(),
    actualOutputQty: round4(actual).toNumber(),
    yieldVarianceQty: diff.toNumber(),
    yieldVariancePct: pct.toNumber(),
    status,
    isFlagged,
  };
}
