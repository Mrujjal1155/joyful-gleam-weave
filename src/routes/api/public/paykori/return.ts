import { createFileRoute } from "@tanstack/react-router";

/** Pay Kori success/cancel redirect. The query is only a hint; we re-verify. */
async function run(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams;
  let body: Record<string, string> = {};
  if (request.method === "POST") {
    try {
      const fd = await request.formData();
      body = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
    } catch {
      /* ignore */
    }
  }
  const orderNo = (q.get("order") ?? "").trim();
  const email = (q.get("email") ?? "").trim();
  const trx = (q.get("transaction_id") ?? q.get("transactionId") ?? body["transaction_id"] ?? body["transactionId"] ?? "").trim();
  if (q.get("cancel") !== "1" && trx) {
    const { settlePaykori } = await import("@/lib/payments/paykori-settle.server");
    await settlePaykori(trx, orderNo || null).catch(() => null);
  }
  const to =
    orderNo && email
      ? `${url.origin}/order/confirmation?order=${encodeURIComponent(orderNo)}&email=${encodeURIComponent(email)}`
      : `${url.origin}/store`;
  return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/public/paykori/return")({
  server: { handlers: { GET: ({ request }) => run(request), POST: ({ request }) => run(request) } },
});
