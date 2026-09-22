/**
 * Unpaid orders stay payable for 30 minutes. After that the order is marked
 * `failed` so the customer can start a fresh one and stock isn't held hostage.
 */
export const ORDER_WINDOW_MS = 30 * 60 * 1000;

/** Marks every pending order older than the window as failed. Safe to call often. */
export async function expireStaleOrders(orderNo?: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cutoff = new Date(Date.now() - ORDER_WINDOW_MS).toISOString();
    let q = supabaseAdmin
      .from("orders")
      .update({ status: "failed", notes: "Payment window expired (30 minutes)" })
      .eq("status", "pending")
      .lt("created_at", cutoff);
    if (orderNo) q = q.eq("order_no", orderNo);
    await q;
  } catch {
    /* expiry is best-effort; never block a read */
  }
}

/** Milliseconds left in the payment window (0 when expired). */
export function msLeft(createdAt: string | Date) {
  const started = new Date(createdAt).getTime();
  if (!Number.isFinite(started)) return 0;
  return Math.max(0, started + ORDER_WINDOW_MS - Date.now());
}
