/** Historical orders lack cost snapshots: use current unit cost, never sale markup. */
export function estimateOrderProfit(order: { status: string; total: number; quantity: number }, unitCost: number | null) {
  const cost = unitCost !== null && Number.isFinite(unitCost) && unitCost >= 0 && Number.isInteger(order.quantity) && order.quantity > 0
    ? Math.round(unitCost * order.quantity * 100) / 100
    : null;
  const paid = order.status === "paid" || order.status === "completed";
  const profit = !paid ? 0 : cost === null || !Number.isFinite(order.total) ? null : Math.round((order.total - cost) * 100) / 100;
  return { cost, profit };
}