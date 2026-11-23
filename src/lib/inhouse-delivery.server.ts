import { z } from "zod";
import { sendDeliveredEmail } from "@/lib/email/notify.server";

const deliveryResult = z.object({ ok: z.boolean(), status: z.enum(["paid", "completed"]), items: z.array(z.string()).nullable(), fresh: z.boolean(), error: z.string().optional() });

/** PostgreSQL locks the actual order and stock; caller-provided quantity/status is never trusted. */
export async function deliverInhouseOrder(orderNo: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("deliver_inhouse_order", { p_order_no: orderNo });
  if (error) {
    console.error("[inhouse] delivery transaction failed", error.code);
    return { ok: false as const, status: "paid" as const, items: null, error: "In-house delivery could not be completed. Please contact support." };
  }
  const result = deliveryResult.parse(data);
  // Only the winning transaction sends a notification. Retrying never takes new stock.
  if (result.ok && result.fresh && result.items) {
    const { data: order } = await supabaseAdmin.from("orders").select("*").eq("order_no", orderNo).single();
    if (order) await sendDeliveredEmail({
      orderNo, productId: order.product_id, productName: order.product_name, quantity: order.quantity,
      total: Number(order.total), unitPrice: Number(order.unit_price), discount: Number(order.discount), couponCode: order.coupon_code ?? "",
      placedAt: order.created_at, customerName: order.customer_name ?? "", customerEmail: order.customer_email ?? "",
      paymentMethod: order.payment_method ?? "", txid: order.txid ?? "", delivery: result.items.join("\n\n"),
    }).catch(() => console.error("[inhouse] delivery email failed; saved delivery is available in order details"));
  }
  return result;
}

export async function resumeInhouseOrders(productId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("orders").select("order_no").eq("product_id", `inhouse:${productId}`).eq("status", "paid").neq("fulfil_status", "completed").order("paid_at").limit(25);
  if (error) throw new Error("Could not read orders awaiting stock.");
  for (const order of data ?? []) {
    const result = await deliverInhouseOrder(order.order_no);
    if (!result.ok) break;
  }
}