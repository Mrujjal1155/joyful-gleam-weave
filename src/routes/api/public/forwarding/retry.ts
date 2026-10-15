import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron endpoint: retries webhook deliveries that are due.
 * Protected by the shared cron secret (never callable anonymously).
 */
async function run(request: Request) {
  const secret = process.env["LOVABLE_CRON_SECRET"] ?? "";
  const provided = request.headers.get("x-cron-secret") ?? new URL(request.url).searchParams.get("secret") ?? "";
  if (!secret || provided !== secret) return new Response("Unauthorized", { status: 401 });

  try {
    const { processWebhookRetries } = await import("@/lib/forwarding/core.server");
    const result = await processWebhookRetries();
    const { recoverStuckPaidOrders } = await import("@/lib/payments/fulfil.server");
    const recovered = await recoverStuckPaidOrders({ limit: 5 }).catch(() => []);
    const { syncAwaitingSupplierOrders } = await import("@/lib/payments/fulfil.server");
    const synced = await syncAwaitingSupplierOrders(5).catch(() => []);
    return Response.json({ ok: true, ...result, recovered, synced }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[forwarding] retry cron failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/public/forwarding/retry")({
  server: { handlers: { GET: ({ request }) => run(request), POST: ({ request }) => run(request) } },
});
