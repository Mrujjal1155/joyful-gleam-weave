/**
 * Single place where a verified payment turns into a delivered order:
 * mark paid → order from the supplier → store the delivery → email the customer.
 *
 * Idempotency guarantees:
 *  - The supplier call always uses the order's stored `external_ref` (created
 *    once when the order row is inserted), so the supplier deduplicates.
 *  - An atomic DB lock (fulfil_status pending|failed → processing) ensures only
 *    one caller (IPN, return page, admin) ever calls the supplier at a time.
 *  - Completed orders return the saved delivery and never call the API again.
 */
import { placeQorixOrder, getQorixOrder, supplierDelivered } from "@/lib/qorix.server";
import { sendDeliveredEmail } from "@/lib/email/notify.server";
import { keepAlive } from "@/lib/background.server";

export type OrderRow = {
  order_no: string;
  product_id: string;
  product_name: string;
  quantity: number;
  total: number | string;
  status: string;
  customer_name: string | null;
  customer_email: string | null;
  payment_method: string | null;
  txid: string | null;
  unit_price?: number | string | null;
  discount?: number | string | null;
  coupon_code?: string | null;
  created_at?: string | null;
};

/** A lock older than this is considered abandoned (worker crashed) and may be taken over. */
const STALE_LOCK_MS = 90 * 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function readState(orderNo: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("orders")
    .select("status, fulfil_status, fulfil_started_at, delivered_content, external_ref, notes")
    .eq("order_no", orderNo)
    .maybeSingle();
  return data as {
    status: string;
    fulfil_status: string;
    fulfil_started_at: string | null;
    delivered_content: unknown;
    external_ref: string | null;
    notes: string | null;
  } | null;
}

async function acquireLock(orderNo: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const now = new Date().toISOString();
  const { data } = await supabaseAdmin
    .from("orders")
    .update({ fulfil_status: "processing", fulfil_started_at: now })
    .eq("order_no", orderNo)
    .in("fulfil_status", ["pending", "failed"])
    .select("id");
  if (data && data.length > 0) return true;

  // Take over an abandoned lock (safe: same external_ref, supplier deduplicates).
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS).toISOString();
  const { data: stale } = await supabaseAdmin
    .from("orders")
    .update({ fulfil_status: "processing", fulfil_started_at: now })
    .eq("order_no", orderNo)
    .eq("fulfil_status", "processing")
    .lt("fulfil_started_at", staleBefore)
    .select("id");
  return !!stale && stale.length > 0;
}

function isTransient(error: string | null | undefined) {
  return /timeout|timed out|network|fetch failed|\(5\d\d\)|\b50[0234]\b|ECONN|aborted/i.test(error ?? "");
}

/**
 * Delivery keeps running even if the caller hangs up (EPS IPN timeout, customer
 * closing the return page) — otherwise Cloudflare cancels it mid supplier call
 * and the order is left at "paid".
 */
export function fulfilPaidOrder(order: OrderRow) {
  return keepAlive(fulfilPaidOrderInner(order));
}

async function fulfilPaidOrderInner(order: OrderRow) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const state = await readState(order.order_no);
  if (!state) return { ok: false as const, status: "paid" as const, error: "Order not found", items: null };
  if (order.product_id.startsWith("inhouse:")) {
    const { deliverInhouseOrder } = await import("@/lib/inhouse-delivery.server");
    return deliverInhouseOrder(order.order_no);
  }
  if (state.status === "completed" || state.fulfil_status === "completed") {
    return { ok: true as const, status: "completed" as const, items: state.delivered_content ?? null };
  }

  if (!(await acquireLock(order.order_no))) {
    // Another caller is fulfilling right now — wait for its saved result.
    for (let i = 0; i < 6; i++) {
      await sleep(500);
      const s = await readState(order.order_no);
      if (s?.fulfil_status === "completed") {
        return { ok: true as const, status: "completed" as const, items: s.delivered_content ?? null };
      }
      if (s?.fulfil_status === "failed") {
        return { ok: false as const, status: "paid" as const, error: s.notes ?? "Fulfillment failed", items: null };
      }
    }
    return { ok: false as const, status: "paid" as const, error: "Delivery is being processed", items: null };
  }

  const externalRef = state.external_ref || `shop-${order.order_no}`;
  if (!state.external_ref) {
    await supabaseAdmin.from("orders").update({ external_ref: externalRef }).eq("order_no", order.order_no);
  }

  // Retry only transient failures, always with the SAME external_ref.
  let out = await placeQorixOrder({
    product_id: order.product_id,
    quantity: order.quantity,
    customer_name: order.customer_name,
    customer_email: order.customer_email,
    external_ref: externalRef,
  });
  for (let attempt = 1; attempt < 3 && !out.ok && isTransient(out.error); attempt++) {
    await sleep(1500 * attempt);
    out = await placeQorixOrder({
      product_id: order.product_id,
      quantity: order.quantity,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
      external_ref: externalRef,
    });
  }

  if (!out.ok || !out.order) {
    await supabaseAdmin
      .from("orders")
      .update({
        status: "paid",
        fulfil_status: "failed",
        paid_at: new Date().toISOString(),
        notes: `Payment verified but lovableCredit.com fulfillment failed: ${out.error ?? ""}`,
      })
      .eq("order_no", order.order_no);
    return { ok: false as const, status: "paid" as const, error: out.error ?? "Fulfillment failed", items: null };
  }

  const supplierId = String(out.order.id ?? out.order.order_no ?? "");
  // The supplier accepted the order but has not handed over the items yet
  // (manual/pending delivery). Never mark it completed with empty content —
  // keep it waiting so "Sync from supplier" / the cron can pull it later.
  if (!supplierDelivered(out.order)) {
    await supabaseAdmin
      .from("orders")
      .update({
        status: "paid",
        fulfil_status: "awaiting_supplier",
        paid_at: new Date().toISOString(),
        qorix_order_id: supplierId,
      })
      .eq("order_no", order.order_no);
    return { ok: false as const, status: "paid" as const, error: `Supplier order is ${out.order.status || "pending"} — waiting for delivery`, items: null };
  }

  const items = out.order.items ?? [];
  await supabaseAdmin
    .from("orders")
    .update({
      status: "completed",
      fulfil_status: "completed",
      paid_at: new Date().toISOString(),
      qorix_order_id: supplierId,
      delivered_content: items,
    })
    .eq("order_no", order.order_no);

  await sendDeliveredEmail({
    orderNo: order.order_no,
    productId: order.product_id,
    unitPrice: Number(order.unit_price ?? 0) || Number(order.total) / Math.max(1, order.quantity),
    discount: Number(order.discount ?? 0),
    couponCode: order.coupon_code ?? "",
    placedAt: order.created_at ?? "",
    productName: order.product_name,
    quantity: order.quantity,
    total: Number(order.total),
    customerName: order.customer_name ?? "",
    customerEmail: order.customer_email ?? "",
    paymentMethod: order.payment_method ?? "",
    txid: order.txid ?? "",
    delivery: Array.isArray(items) ? items.join("\n") : items,
  });

  return { ok: true as const, status: "completed" as const, items };
}

/**
 * Self-healing: a verified order can be left at status "paid" when the worker
 * that was delivering it is cut off (Cloudflare time/CPU limit) after the
 * payment was claimed but before the supplier result was saved. Such orders are
 * picked up again here — the supplier call reuses the same external_ref, so it
 * can never deliver twice.
 */
export async function recoverStuckPaidOrders(opts: { orderNo?: string; limit?: number } = {}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS).toISOString();
  let q = supabaseAdmin
    .from("orders")
    .select("*")
    .eq("status", "paid")
    .or(`fulfil_status.eq.pending,and(product_id.like.inhouse:%,fulfil_status.eq.failed),and(fulfil_status.eq.processing,fulfil_started_at.lt.${staleBefore})`)
    .order("paid_at", { ascending: true })
    .limit(opts.limit ?? 5);
  if (opts.orderNo) q = q.eq("order_no", opts.orderNo);
  const { data } = await q;
  const results: { order_no: string; status: string }[] = [];
  for (const row of (data ?? []) as OrderRow[]) {
    const done = await fulfilPaidOrder({ ...row, status: "paid" }).catch(() => null);
    results.push({ order_no: row.order_no, status: done?.status ?? "error" });
  }
  return results;
}

/**
 * Pulls the supplier's current copy of an order and mirrors it locally.
 * Picks up items the supplier delivered later or changed manually. Never places
 * a new supplier order. Emails the customer only when items arrive for the
 * first time or change.
 */
export async function syncSupplierOrder(orderNo: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin.from("orders").select("*").eq("order_no", orderNo).maybeSingle();
  if (!row) return { ok: false as const, changed: false, status: "missing", error: "Order not found" };
  if (row.status !== "paid" && row.status !== "completed") {
    return { ok: false as const, changed: false, status: String(row.status), error: "Order is not paid" };
  }
  if (row.product_id.startsWith("inhouse:")) {
    const { deliverInhouseOrder } = await import("@/lib/inhouse-delivery.server");
    const result = await keepAlive(deliverInhouseOrder(orderNo));
    return { ok: result.ok, changed: result.ok && row.status !== "completed", status: result.status, error: result.error ?? null };
  }
  const found = await getQorixOrder({ id: row.qorix_order_id, external_ref: row.external_ref || `shop-${orderNo}` });
  if (!found.ok || !found.order) {
    return { ok: false as const, changed: false, status: String(row.status), error: found.error ?? "Supplier order not found" };
  }
  const sup = found.order;
  if (!supplierDelivered(sup)) {
    await supabaseAdmin
      .from("orders")
      .update({ qorix_order_id: String(sup.id ?? ""), ...(row.status === "paid" ? { fulfil_status: "awaiting_supplier" } : {}) })
      .eq("order_no", orderNo);
    return { ok: false as const, changed: false, status: String(row.status), error: `Supplier status: ${sup.status || "pending"} (no items yet)` };
  }
  const items = (sup.items ?? []).map((i) => String(i));
  const before = JSON.stringify(row.delivered_content ?? null);
  const changed = before !== JSON.stringify(items);
  await supabaseAdmin
    .from("orders")
    .update({
      status: "completed",
      fulfil_status: "completed",
      qorix_order_id: String(sup.id ?? ""),
      delivered_content: items,
      paid_at: row.paid_at ?? new Date().toISOString(),
    })
    .eq("order_no", orderNo);
  if (changed && row.customer_email) {
    await sendDeliveredEmail({
      orderNo,
      productId: String(row.product_id ?? ""),
      unitPrice: Number(row.unit_price ?? 0),
      discount: Number(row.discount ?? 0),
      couponCode: row.coupon_code ?? "",
      placedAt: row.created_at ?? "",
      productName: String(row.product_name ?? ""),
      quantity: Number(row.quantity ?? 1),
      total: Number(row.total ?? 0),
      customerName: row.customer_name ?? "",
      customerEmail: row.customer_email ?? "",
      paymentMethod: row.payment_method ?? "",
      txid: row.txid ?? "",
      delivery: items.join("\n"),
    }).catch(() => null);
  }
  return { ok: true as const, changed, status: "completed", error: null };
}

/** Cron: orders the supplier accepted but had not delivered yet. */
export async function syncAwaitingSupplierOrders(limit = 5) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("orders")
    .select("order_no")
    .eq("status", "paid")
    .eq("fulfil_status", "awaiting_supplier")
    .order("paid_at", { ascending: true })
    .limit(limit);
  const out: { order_no: string; status: string }[] = [];
  for (const r of data ?? []) {
    const s = await syncSupplierOrder(String(r.order_no)).catch(() => null);
    out.push({ order_no: String(r.order_no), status: s?.status ?? "error" });
  }
  return out;
}
