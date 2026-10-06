import { createFileRoute } from "@tanstack/react-router";

/**
 * Pay Kori webhook. The payload is unsigned, so it is treated only as a hint:
 * the transaction id is re-verified with Pay Kori before any order is settled.
 */
export const Route = createFileRoute("/api/public/paykori/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let p: Record<string, unknown> = {};
        try {
          p = (await request.json()) as Record<string, unknown>;
        } catch {
          return new Response("bad request", { status: 400 });
        }
        const trx = String(p["transactionId"] ?? p["transaction_id"] ?? "").trim().slice(0, 100);
        if (!trx) return new Response("missing transaction", { status: 400 });
        const { settlePaykori } = await import("@/lib/payments/paykori-settle.server");
        const r = await settlePaykori(trx, null).catch(() => ({ ok: false }));
        return Response.json({ received: true, settled: r.ok });
      },
    },
  },
});
