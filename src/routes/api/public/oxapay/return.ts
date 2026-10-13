import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

async function run(request: Request) {
  const url = new URL(request.url);
  const q = z.object({ order: z.string().min(1).max(100), email: z.string().email().max(254) }).safeParse(Object.fromEntries(url.searchParams));
  if (q.success) {
    // Best effort: settle by the track ID we stored, never by a query hint.
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: row } = await supabaseAdmin.from("orders").select("txid,status").eq("order_no", q.data.order).eq("payment_method", "oxapay").maybeSingle();
      const trackId = row?.txid?.startsWith("OXA-") ? row.txid.slice(4) : null;
      if (trackId && row?.status !== "completed") {
        const { settleOxapay } = await import("@/lib/payments/oxapay-settle.server");
        await settleOxapay(trackId);
      }
    } catch { /* confirmation page keeps polling */ }
  }
  const to = q.success ? `/order/confirmation?${new URLSearchParams({ order: q.data.order, email: q.data.email })}` : "/store";
  return new Response(null, { status: 302, headers: { Location: new URL(to, url.origin).href, "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/public/oxapay/return")({ server: { handlers: { GET: ({ request }) => run(request) } } });
