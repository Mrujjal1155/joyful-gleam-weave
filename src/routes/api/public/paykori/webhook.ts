import { createFileRoute } from "@tanstack/react-router";

/**
 * Pay Kori server-to-server webhook.
 *
 * The payload is UNTRUSTED: anybody can POST here. We only read the transaction
 * id out of it and then ask the gateway what really happened. Nothing is
 * delivered unless the gateway reports the transaction as completed with an
 * amount that covers the order total.
 */
async function run(request: Request) {
  let payload: Record<string, unknown> = {};
  try {
    const raw = await request.text();
    payload = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    payload = {};
  }

  const transactionId = String(
    payload["transactionId"] ?? payload["transaction_id"] ?? payload["trxId"] ?? "",
  ).trim();
  const orderNo = String(payload["order_id"] ?? payload["orderId"] ?? "").trim() || null;

  if (!transactionId) return Response.json({ ok: false, error: "missing transactionId" }, { status: 400 });

  const { settlePaykoriTransaction } = await import("@/lib/payments/paykori-settle.server");
  const result = await settlePaykoriTransaction(transactionId, orderNo);
  // Always 200 so the gateway does not hammer retries on unrelated states.
  return Response.json({ ok: true, result });
}

export const Route = createFileRoute("/api/public/paykori/webhook")({
  server: { handlers: { POST: ({ request }) => run(request) } },
});
