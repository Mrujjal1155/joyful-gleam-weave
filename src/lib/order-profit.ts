/** Use the order's saved cost first; historical fallbacks remain explicitly estimated. */
export type ProfitOrder = { status: string; total: number; quantity: number; unit_cost_usd?: number | null; paid_at?: string | null; created_at?: string };
export function orderAccounting(order: ProfitOrder, currentCost: number | null) {
  const saved = order.unit_cost_usd != null;
  return { ...estimateOrderProfit(order, saved ? Number(order.unit_cost_usd) : currentCost), estimated: !saved };
}
export function sumAccounting(rows: Array<{ status: string; total: number; cost: number | null; profit: number | null; estimated: boolean }>) {
  const paid = rows.filter((r) => r.status === "paid" || r.status === "completed");
  const missingCosts = paid.filter((r) => r.cost === null).length;
  const round = (n: number) => Math.round(n * 100) / 100;
  return { revenue: round(paid.reduce((s, r) => s + r.total, 0)),
    cost: missingCosts ? null : round(paid.reduce((s, r) => s + (r.cost ?? 0), 0)),
    profit: missingCosts ? null : round(paid.reduce((s, r) => s + (r.profit ?? 0), 0)),
    missingCosts, estimatedOrders: paid.filter((r) => r.estimated && r.cost !== null).length };
}
export function accountingDate(order: ProfitOrder) {
  return new Date(order.paid_at || order.created_at || "");
}
export function bangladeshDayStart(now: number) {
  return Math.floor((now + 6 * 3600_000) / 86_400_000) * 86_400_000 - 6 * 3600_000;
}
export function estimateOrderProfit(order: { status: string; total: number; quantity: number }, unitCost: number | null) {
  const cost = unitCost !== null && Number.isFinite(unitCost) && unitCost >= 0 && Number.isInteger(order.quantity) && order.quantity > 0
    ? Math.round(unitCost * order.quantity * 100) / 100
    : null;
  const paid = order.status === "paid" || order.status === "completed";
  const profit = !paid ? 0 : cost === null || !Number.isFinite(order.total) ? null : Math.round((order.total - cost) * 100) / 100;
  return { cost, profit };
}