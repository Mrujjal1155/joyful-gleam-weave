/**
 * Single place where a verified payment turns into a delivered order:
 * mark paid → order from the supplier → store the delivery → email the customer.
 * Safe to call twice: an already completed order is never re-fulfilled.
 */
import { placeQorixOrder } from "@/lib/qorix.server";
import { sendDeliveredEmail } from "@/lib/email/notify.server";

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

/** Supplier hiccups that are worth retrying a moment later. */
function isTransient(error: string | null | undefined) {
  const e = (error ?? "").toLowerCase();
  return (
    e.includes("stock") ||
    e.includes("timeout") ||
    e.includes("temporar") ||
    e.includes("network") ||
    e.includes("try again") ||
    e.includes("429") ||
    e.includes("500") ||
    e.includes("502") ||
    e.includes("503")
  );
}

export async function fulfilPaidOrder(order: OrderRow) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (order.status === "completed") {
    return { ok: true as const, status: "completed" as const, items: null };
  }

  // Supplier stock can flicker to zero for a second while it restocks, so a
  // paid order gets a few quick attempts before it is parked for the admin.
  let out = await placeQorixOrder({
    product_id: order.product_id,
    quantity: order.quantity,
    customer_name: order.customer_name,
    customer_email: order.customer_email,
  });
  for (let attempt = 1; attempt < 3 && (!out.ok || !out.order) && isTransient(out.error); attempt++) {
    await new Promise((r) => setTimeout(r, attempt * 1500));
    out = await placeQorixOrder({
      product_id: order.product_id,
      quantity: order.quantity,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
    });
  }


  if (!out.ok || !out.order) {
    await supabaseAdmin
      .from("orders")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
        notes: `Payment verified but lovableCredit.com fulfillment failed: ${out.error ?? ""}`,
      })
      .eq("order_no", order.order_no);
    return { ok: false as const, status: "paid" as const, error: out.error ?? "Fulfillment failed", items: null };
  }

  const items = out.order.items ?? [];
  await supabaseAdmin
    .from("orders")
    .update({
      status: "completed",
      paid_at: new Date().toISOString(),
      qorix_order_id: String(out.order.id ?? out.order.order_no ?? ""),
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
