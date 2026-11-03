import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

async function run(request: Request) {
  const url = new URL(request.url);
  const query = z.object({ order: z.string().min(1).max(100), email: z.string().email().max(254) }).safeParse(Object.fromEntries(url.searchParams));
  if (query.success) {
    // Returning is never proof of payment: look up our own saved invoice and re-verify it with QuickCash.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("orders").select("txid").eq("order_no", query.data.order).eq("payment_method", "quickcash").maybeSingle();
    const invoice = row?.txid?.startsWith("QCI-") ? row.txid.slice(4) : null;
    if (invoice) {
      const { keepAlive } = await import("@/lib/background.server");
      const { settleQuickCash } = await import("@/lib/payments/quickcash-settle.server");
      await keepAlive(settleQuickCash(invoice).catch(() => ({ ok: false })));
    }
  }
  const to = query.success ? `/order/confirmation?${new URLSearchParams({ order: query.data.order, email: query.data.email })}` : "/store";
  return new Response(null, { status: 302, headers: { Location: new URL(to, url.origin).href, "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/public/quickcash/return")({ server: { handlers: { GET: ({ request }) => run(request) } } });
