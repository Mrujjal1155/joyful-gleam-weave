/** Automatic markup used when a custom price would make no profit. */
export const MIN_PROFIT_PERCENT = 35;

/** Lowest selling price that still keeps MIN_PROFIT_PERCENT over the supplier cost. */
export function minProfitFloor(supplierCost: number, minPercent = MIN_PROFIT_PERCENT) {
  if (!(supplierCost > 0)) return 0;
  return Math.ceil(supplierCost * (1 + minPercent / 100) * 100) / 100;
}

/**
 * Any positive profit keeps the custom price, even below the automatic markup.
 * At supplier cost or below, switch to the automatic markup instead.
 */
export function customPriceProfitable(customPrice: number, supplierCost: number) {
  if (!(supplierCost > 0)) return true;
  return customPrice > supplierCost;
}

export function resolveCustomPrice(customPrice: number | null, supplierCost: number, defaultPrice: number) {
  if (customPrice == null) return defaultPrice;
  return customPriceProfitable(customPrice, supplierCost) ? customPrice : minProfitFloor(supplierCost);
}
