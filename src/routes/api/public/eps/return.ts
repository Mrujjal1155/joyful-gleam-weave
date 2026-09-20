import { createFileRoute } from "@tanstack/react-router";

/**
 * Success / fail / cancel redirect target of the EPS hosted checkout. The query
 * string is only a hint — the payment is always re-verified against the gateway
 * before anything is delivered.
 */
function redirectTo(url: string) {
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
}

async function run(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const q = url.searchParams;
  const orderNo = (q.get("order") ?? q.get("CustomerOrderId") ?? "").trim();
  const email = (q.get("email") ?? "").trim();
  const cancelled = q.get("cancel") === "1" || q.get("fail") === "1";
  const merchantTransactionId = (
    q.get("mtx") ??
    q.get("MerchantTransactionId") ??
    q.get("merchantTransactionId") ??
    ""
  ).trim();
  const epsTransactionId = (q.get("EpsTransactionId") ?? q.get("EPSTransactionId") ?? "").trim();

  if (!cancelled && (merchantTransactionId || epsTransactionId)) {
    const { settleEpsTransaction } = await import("@/lib/payments/eps-settle.server");
    await settleEpsTransaction(
      { merchantTransactionId, epsTransactionId },
      orderNo || null,
    ).catch(() => null);
  }

  if (orderNo && email) {
    return redirectTo(
      `${origin}/order/confirmation?order=${encodeURIComponent(orderNo)}&email=${encodeURIComponent(email)}`,
    );
  }
  return redirectTo(`${origin}/store`);
}

export const Route = createFileRoute("/api/public/eps/return")({
  server: {
    handlers: {
      GET: ({ request }) => run(request),
      POST: ({ request }) => run(request),
    },
  },
});
