/**
 * Pay Kori settlement. Webhooks and success redirects are only hints: the
 * gateway itself is asked what happened (`payment/verify`) before an order is
 * ever marked paid, and one transaction can only settle one order.
 */
import { paykoriConfig, verifyPayment as verifyPaykori, isPaid, bdtToUsd } from "@/lib/paykori.server";
import { loadPaymentSettings } from "@/lib/payments/settings.server";
import { fulfilPaidOrder, type OrderRow } from "@/lib/payments/fulfil.server";

export type SettleResult = {
  ok: boolean;
  status: "completed" | "paid" | "pending" | "error";
  orderNo?: string | null;
  email?: string | null;
  error?: string;
};

export async function settlePaykoriTransaction(
  transactionId: string,
  orderNoHint?: string | null,
): Promise<SettleResult> {
  const tx = (transactionId ?? "").trim();
  if (!tx) return { ok: false, status: "error", error: "Missing transaction id." };

  const cfg = paykoriConfig(await loadPaymentSettings());
  if (!cfg.enabled) return { ok: false, status: "error", error: "Pay Kori is not configured." };

  const v = await verifyPaykori(cfg, tx);
  if (!v.ok) return { ok: false, status: "pending", error: v.error ?? "Verification failed." };

  const orderNo = (v.info.orderId || orderNoHint || "").trim();
  if (!orderNo) return { ok: false, status: "error", error: "Payment has no order reference." };

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin
    .from("orders")
    .select("*")
    .eq("order_no", orderNo)
    .maybeSingle();
  if (!row) return { ok: false, status: "error", error: "Order not found.", orderNo };

  const order = row as unknown as OrderRow & { customer_email: string | null };
  if (order.status === "completed") {
    return { ok: true, status: "completed", orderNo, email: order.customer_email };
  }

  if (!isPaid(v.info.status)) {
    return { ok: false, status: "pending", orderNo, email: order.customer_email, error: `Gateway status: ${v.info.status}` };
  }

  const paidUsd = bdtToUsd(v.info.amount, cfg.rate);
  if (paidUsd + 0.5 < Number(order.total)) {
    await supabaseAdmin
      .from("orders")
      .update({ notes: `Pay Kori paid ${paidUsd} USD, expected ${order.total} USD.` })
      .eq("order_no", orderNo);
    return { ok: false, status: "pending", orderNo, email: order.customer_email, error: "Paid amount is lower than the order total." };
  }

  // One transaction can only ever settle one order.
  const { data: used } = await supabaseAdmin
    .from("orders")
    .select("order_no")
    .neq("order_no", orderNo)
    .eq("txid", tx)
    .limit(1);
  if (Array.isArray(used) && used.length > 0) {
    return { ok: false, status: "error", orderNo, error: "This transaction was already used." };
  }

  await supabaseAdmin
    .from("orders")
    .update({ txid: tx, status: "paid", paid_at: new Date().toISOString() })
    .eq("order_no", orderNo);

  const done = await fulfilPaidOrder({ ...order, txid: tx, status: "paid" });
  return {
    ok: done.ok,
    status: done.status,
    orderNo,
    email: order.customer_email,
    ...(done.ok ? {} : { error: (done as { error?: string }).error ?? "Fulfilment failed" }),
  };
}
