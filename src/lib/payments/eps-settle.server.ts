/**
 * EPS settlement. Return URLs and IPN callbacks are only hints: the gateway
 * itself is asked what happened (CheckMerchantTransactionStatus) before an
 * order is ever marked paid, and one transaction can only settle one order.
 */
import { epsConfig, verifyTransaction, isPaid, bdtToUsd } from "@/lib/eps.server";
import { loadPaymentSettings } from "@/lib/payments/settings.server";
import { fulfilPaidOrder, type OrderRow } from "@/lib/payments/fulfil.server";
import { keepAlive } from "@/lib/background.server";

export type SettleResult = {
  ok: boolean;
  status: "completed" | "paid" | "pending" | "error";
  orderNo?: string | null;
  email?: string | null;
  error?: string;
};

/** Survives the caller disconnecting (EPS IPN timeouts), see keepAlive. */
export function settleEpsTransaction(
  ids: { merchantTransactionId?: string | null; epsTransactionId?: string | null },
  orderNoHint?: string | null,
): Promise<SettleResult> {
  return keepAlive(settleEpsInner(ids, orderNoHint));
}

async function settleEpsInner(
  ids: { merchantTransactionId?: string | null; epsTransactionId?: string | null },
  orderNoHint?: string | null,
): Promise<SettleResult> {
  const cfg = epsConfig(await loadPaymentSettings());
  if (!cfg.enabled) return { ok: false, status: "error", error: "EPS is not configured." };

  const v = await verifyTransaction(cfg, ids);
  if (!v.ok) return { ok: false, status: "pending", error: v.error ?? "Verification failed." };

  const tx = (v.info.merchantTransactionId || ids.merchantTransactionId || v.info.epsTransactionId || "").trim();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Orders are matched by the merchant transaction id stored at checkout,
  // falling back to the order number supplied in the callback.
  let row: unknown = null;
  if (tx) {
    const { data } = await supabaseAdmin.from("orders").select("*").eq("txid", tx).maybeSingle();
    row = data;
  }
  if (!row && orderNoHint) {
    const { data } = await supabaseAdmin.from("orders").select("*").eq("order_no", orderNoHint).maybeSingle();
    row = data;
  }
  if (!row) return { ok: false, status: "error", error: "Order not found.", orderNo: orderNoHint ?? null };

  const order = row as OrderRow & { customer_email: string | null; notes: string | null };
  const orderNo = order.order_no;

  if (order.status === "completed") {
    return { ok: true, status: "completed", orderNo, email: order.customer_email };
  }

  if (!isPaid(v.info.status)) {
    return {
      ok: false,
      status: "pending",
      orderNo,
      email: order.customer_email,
      error: `Gateway status: ${v.info.status || "unknown"}`,
    };
  }

  // A cart payment covers several orders that were created together. They are
  // tagged with the same group id, delivered one after another, and the paid
  // amount is checked against the sum of the whole group.
  const groupId = /CART:([A-Za-z0-9-]+)/.exec(order.notes ?? "")?.[1] ?? null;
  let siblings: (OrderRow & { customer_email: string | null })[] = [];
  if (groupId) {
    const { data: groupRows } = await supabaseAdmin
      .from("orders")
      .select("*")
      .like("notes", `%CART:${groupId}%`)
      .order("created_at", { ascending: true });
    siblings = ((groupRows ?? []) as (OrderRow & { customer_email: string | null })[]).filter(
      (r) => r.order_no !== orderNo,
    );
  }
  const expectedTotal =
    Number(order.total) + siblings.reduce((sum, r) => sum + Number(r.total ?? 0), 0);

  const paidUsd = bdtToUsd(v.info.amount, cfg.rate);
  if (paidUsd + 0.5 < expectedTotal) {
    await supabaseAdmin
      .from("orders")
      .update({ notes: `EPS paid ${paidUsd} USD, expected ${order.total} USD.` })
      .eq("order_no", orderNo);
    return {
      ok: false,
      status: "pending",
      orderNo,
      email: order.customer_email,
      error: "Paid amount is lower than the order total.",
    };
  }

  // One transaction can only ever settle one order.
  if (tx) {
    const { data: used } = await supabaseAdmin
      .from("orders")
      .select("order_no")
      .neq("order_no", orderNo)
      .eq("txid", tx)
      .limit(1);
    if (Array.isArray(used) && used.length > 0) {
      return { ok: false, status: "error", orderNo, error: "This transaction was already used." };
    }
  }

  // Never downgrade an order another caller (IPN / return page) already completed.
  const { error: claimErr } = await supabaseAdmin
    .from("orders")
    .update({ txid: tx || order.txid, status: "paid", paid_at: new Date().toISOString() })
    .eq("order_no", orderNo)
    .neq("status", "completed")
    .neq("fulfil_status", "completed");
  if (claimErr) {
    return { ok: false, status: "error", orderNo, error: "This transaction was already used." };
  }
  if (order.status !== "paid") {
    const { countCouponUse } = await import("@/lib/payments/verify.server");
    await countCouponUse(order.coupon_code);
  }

  const done = await fulfilPaidOrder({ ...order, txid: tx || order.txid, status: "paid" });

  // Deliver the rest of the cart, one order at a time, in the order they were added.
  for (const sib of siblings) {
    if (sib.status === "completed") continue;
    const sibTx = `${tx || order.txid}-${sib.order_no}`;
    await supabaseAdmin
      .from("orders")
      .update({ txid: sib.txid || sibTx, status: "paid", paid_at: new Date().toISOString() })
      .eq("order_no", sib.order_no)
      .neq("status", "completed")
      .neq("fulfil_status", "completed");
    await fulfilPaidOrder({ ...sib, txid: sib.txid || sibTx, status: "paid" });
  }

  return {
    ok: done.ok,
    status: done.status,
    orderNo,
    email: order.customer_email,
    ...(done.ok ? {} : { error: (done as { error?: string }).error ?? "Fulfilment failed" }),
  };
}
