/** Minimum profit over supplier cost that every sale must keep, even with a custom price. */
export const MIN_PROFIT_PERCENT = 35;

/** Lowest selling price that still keeps MIN_PROFIT_PERCENT over the supplier cost. */
export function minProfitFloor(supplierCost: number, minPercent = MIN_PROFIT_PERCENT) {
  if (!(supplierCost > 0)) return 0;
  return Math.ceil(supplierCost * (1 + minPercent / 100) * 100) / 100;
}

/**
 * A custom price is never raised automatically. When the supplier rate climbs
 * so high that the custom price would earn less than MIN_PROFIT_PERCENT, the
 * custom price is considered unprofitable and gets auto-disabled instead.
 */
export function customPriceProfitable(customPrice: number, supplierCost: number, minPercent = MIN_PROFIT_PERCENT) {
  if (!(supplierCost > 0)) return true;
  return customPrice >= minProfitFloor(supplierCost, minPercent);
}
