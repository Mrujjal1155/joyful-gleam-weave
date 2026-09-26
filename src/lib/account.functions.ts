import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AccountOrder = {
  id: string;
  order_no: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  discount: number;
  coupon_code: string | null;
  status: string;
  payment_method: string | null;
  txid: string | null;
  customer_name: string | null;
  customer_email: string | null;
  notes: string | null;
  delivered_content: string | null;
  paid_at: string | null;
  created_at: string;
};

/** Orders that belong to the signed-in customer, matched on their account email. */
export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = String((context.claims as { email?: string } | null)?.email ?? "").toLowerCase();
    if (!email) return { email: "", orders: [] as AccountOrder[] };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { expireStaleOrders } = await import("@/lib/orders-expiry.server");
    await expireStaleOrders();
    const { data } = await supabaseAdmin
      .from("orders")
      .select(
        "id, order_no, product_id, product_name, quantity, unit_price, total, discount, coupon_code, status, payment_method, txid, customer_name, customer_email, notes, delivered_content, paid_at, created_at",
      )
      // Escape LIKE wildcards: an account like "j_hn@x.com" must not match "john@x.com".
      .ilike("customer_email", email.replace(/[\\%_]/g, (c) => `\\${c}`))
      .order("created_at", { ascending: false })
      .limit(100);

    return {
      email,
      orders: (data ?? []).map((o) => ({
        id: String(o.id),
        order_no: String(o.order_no),
        product_id: String(o.product_id ?? ""),
        product_name: String(o.product_name ?? ""),
        quantity: Number(o.quantity ?? 1),
        unit_price: Number(o.unit_price ?? 0),
        total: Number(o.total ?? 0),
        discount: Number(o.discount ?? 0),
        coupon_code: o.coupon_code ?? null,
        status: String(o.status ?? "pending"),
        payment_method: o.payment_method ?? null,
        txid: o.txid ?? null,
        customer_name: o.customer_name ?? null,
        customer_email: o.customer_email ?? null,
        notes: o.notes ?? null,
        delivered_content:
          o.delivered_content == null
            ? null
            : typeof o.delivered_content === "string"
              ? o.delivered_content
              : JSON.stringify(o.delivered_content, null, 2),
        paid_at: o.paid_at ? String(o.paid_at) : null,
        created_at: String(o.created_at),
      })) as AccountOrder[],
    };
  });
