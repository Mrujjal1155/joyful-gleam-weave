import { createFileRoute } from "@tanstack/react-router";

/**
 * Browser return target for forwarded payments. The query string is only a
 * hint — the transaction is re-verified against EPS, and the customer is sent
 * back to the REGISTERED domain of the originating website (never to an
 * arbitrary URL supplied by the caller).
 */
async function run(request: Request) {
  const url = new URL(request.url);
  const mtx = (url.searchParams.get("mtx") ?? "").trim();
  const cancelled = url.searchParams.get("cancel") === "1";
  const failed = url.searchParams.get("fail") === "1";

  let target = `${url.origin}/`;
  try {
    const { settleForwardTransaction } = await import("@/lib/forwarding/core.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const result = await settleForwardTransaction({ merchantTransactionId: mtx }, { cancelled, source: "return" });

    if (mtx) {
      const { data: tx } = await supabaseAdmin
        .from("eps_forwarding_transactions")
        .select("order_id, website_id, status")
        .eq("merchant_transaction_id", mtx)
        .maybeSingle();
      if (tx) {
        const { data: site } = await supabaseAdmin
          .from("eps_forwarding_websites")
          .select("domain")
          .eq("id", tx.website_id)
          .maybeSingle();
        const domain = (site?.domain ?? "").trim();
        if (domain) {
          const base = domain.startsWith("http") ? domain : `https://${domain}`;
          const status = cancelled ? "CANCELLED" : failed ? "FAILED" : (result.status ?? tx.status);
          target = `${base.replace(/\/+$/, "")}/?payment_status=${encodeURIComponent(String(status))}&order_id=${encodeURIComponent(tx.order_id)}`;
        }
      }
    }
  } catch (e) {
    console.error("[forwarding] return failed:", e);
  }

  return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/public/eps/forward-return")({
  server: { handlers: { GET: ({ request }) => run(request), POST: ({ request }) => run(request) } },
});
