import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron endpoint: retries fulfilment for orders that are paid but were never
 * delivered (usually the supplier was momentarily out of stock).
 * Protected by the shared cron secret (never callable anonymously).
 */
async function run(request: Request) {
  const secret = process.env["LOVABLE_CRON_SECRET"] ?? "";
  const provided =
    request.headers.get("x-cron-secret") ?? new URL(request.url).searchParams.get("secret") ?? "";
  if (!secret || provided !== secret) return new Response("Unauthorized", { status: 401 });

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: rows } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("status", "paid")
      .is("delivered_content", null)
      .gte("created_at", since)
      .limit(25);

    const { fulfilPaidOrder } = await import("@/lib/payments/fulfil.server");
    let delivered = 0;
    for (const row of rows ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const o = row as any;
      const out = await fulfilPaidOrder({
        order_no: String(o.order_no),
        product_id: String(o.product_id),
        product_name: String(o.product_name),
        quantity: Number(o.quantity),
        total: Number(o.total),
        status: "paid",
        customer_name: o.customer_name ?? null,
        customer_email: o.customer_email ?? null,
        payment_method: o.payment_method ?? null,
        txid: o.txid ?? null,
        unit_price: o.unit_price ?? null,
        discount: o.discount ?? null,
        coupon_code: o.coupon_code ?? null,
        created_at: o.created_at ?? null,
      });
      if (out.ok) delivered += 1;
    }
    return Response.json(
      { ok: true, checked: rows?.length ?? 0, delivered },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("[orders] delivery retry cron failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/public/orders/retry-delivery")({
  server: {
    handlers: { GET: ({ request }) => run(request), POST: ({ request }) => run(request) },
  },
});
