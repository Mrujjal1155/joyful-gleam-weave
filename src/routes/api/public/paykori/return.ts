import { createFileRoute } from "@tanstack/react-router";

/**
 * Success / cancel redirect target of the Pay Kori hosted checkout. Like the
 * webhook, the query string is only a hint — the payment is always re-verified
 * against the gateway before anything is delivered.
 */
function redirectTo(url: string) {
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
}

async function run(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const orderNo = (url.searchParams.get("order") ?? url.searchParams.get("order_id") ?? "").trim();
  const email = (url.searchParams.get("email") ?? "").trim();
  const cancelled = url.searchParams.get("cancel") === "1";
  const transactionId = (
    url.searchParams.get("transaction_id") ??
    url.searchParams.get("transactionId") ??
    url.searchParams.get("trxId") ??
    ""
  ).trim();

  if (!cancelled && transactionId) {
    const { settlePaykoriTransaction } = await import("@/lib/payments/paykori-settle.server");
    await settlePaykoriTransaction(transactionId, orderNo || null).catch(() => null);
  }

  if (orderNo && email) {
    return redirectTo(
      `${origin}/order/confirmation?order=${encodeURIComponent(orderNo)}&email=${encodeURIComponent(email)}`,
    );
  }
  return redirectTo(`${origin}/store`);
}

export const Route = createFileRoute("/api/public/paykori/return")({
  server: {
    handlers: {
      GET: ({ request }) => run(request),
      POST: ({ request }) => run(request),
    },
  },
});
