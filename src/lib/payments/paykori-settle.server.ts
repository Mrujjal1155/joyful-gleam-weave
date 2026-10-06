/** Pay Kori settlement: always re-verified with the gateway before delivery. */
import { paykoriConfig, verifyPayment, isPaykoriPaid } from "@/lib/paykori.server";
import { bdtToUsd } from "@/lib/eps.server";
import { loadPaymentSettings } from "@/lib/payments/settings.server";
import { fulfilPaidOrder, type OrderRow } from "@/lib/payments/fulfil.server";
import { claimPayment } from "@/lib/payments/verify.server";

export async function settlePaykori(transactionId: string, orderNoHint: string | null) {
  const cfg = paykoriConfig(await loadPaymentSettings());
  if (!cfg.ready) return { ok: false, error: "Pay Kori is not configured." };
  const v = await verifyPayment(cfg, transactionId);
  if (!v.ok) return { ok: false, error: v.error };
  if (!isPaykoriPaid(v.info.status)) return { ok: false, error: `Status: ${v.info.status || "unknown"}` };

  const orderNo = v.info.orderId || orderNoHint;
  if (!orderNo) return { ok: false, error: "Order not found." };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin.from("orders").select("*").eq("order_no", orderNo).maybeSingle();
  if (!row) return { ok: false, error: "Order not found." };
  const order = row as OrderRow & { payment_method?: string | null };
  if (order.status === "completed") return { ok: true };
  if (order.payment_method !== "paykori") return { ok: false, error: "Order is not a Pay Kori order." };

  const paidUsd = bdtToUsd(v.info.amount, cfg.rate);
  if (paidUsd + 0.5 < Number(order.total)) return { ok: false, error: "Paid amount is lower than the order total." };

  const tx = `PK-${v.info.transactionId}`;
  if (order.status !== "paid") {
    // Atomic: the unique paid-txid index stops one payment settling two orders.
    const claimed = await claimPayment(orderNo, tx);
    if (!claimed) return { ok: false, error: "This transaction was already used." };
  }
  const done = await fulfilPaidOrder({ ...order, txid: tx, status: "paid" });
  return { ok: done.ok };
}
