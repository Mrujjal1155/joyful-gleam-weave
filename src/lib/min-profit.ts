/** Minimum profit over supplier cost that every sale must keep, even with a custom price. */
export const MIN_PROFIT_PERCENT = 35;

/** Final price = custom price, but never below supplier cost + MIN_PROFIT_PERCENT. */
export function enforceMinProfit(price: number, supplierCost: number, minPercent = MIN_PROFIT_PERCENT) {
  if (!(supplierCost > 0)) return price;
  const floor = Math.ceil(supplierCost * (1 + minPercent / 100) * 100) / 100;
  return price < floor ? floor : price;
}
