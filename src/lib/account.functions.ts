import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AccountOrder = {
  id: string;
  order_no: string;
  product_name: string;
  quantity: number;
  total: number;
  status: string;
  payment_method: string | null;
  created_at: string;
};

/** Orders that belong to the signed-in customer, matched on their account email. */
export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = String((context.claims as { email?: string } | null)?.email ?? "").toLowerCase();
    if (!email) return { email: "", orders: [] as AccountOrder[] };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("orders")
      .select("id, order_no, product_name, quantity, total, status, payment_method, created_at")
      .ilike("customer_email", email)
      .order("created_at", { ascending: false })
      .limit(100);

    return {
      email,
      orders: (data ?? []).map((o) => ({
        id: String(o.id),
        order_no: String(o.order_no),
        product_name: String(o.product_name ?? ""),
        quantity: Number(o.quantity ?? 1),
        total: Number(o.total ?? 0),
        status: String(o.status ?? "pending"),
        payment_method: o.payment_method ?? null,
        created_at: String(o.created_at),
      })) as AccountOrder[],
    };
  });
