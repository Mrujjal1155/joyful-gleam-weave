import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const schema = z.object({ track_id: z.coerce.string().regex(/^[A-Za-z0-9_-]{1,64}$/), status: z.string().optional() }).passthrough();

async function receive(request: Request) {
  const raw = await request.text();
  if (raw.length > 20000) return new Response("Payload too large", { status: 413 });
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad request", { status: 400 }); }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
  const { oxapayConfig, verifyOxaHmac } = await import("@/lib/oxapay.server");
  const cfg = oxapayConfig(await loadPaymentSettings());
  if (!(await verifyOxaHmac(cfg, raw, request.headers.get("hmac")))) return new Response("Invalid signature", { status: 401 });
  if ((parsed.data.status ?? "").toLowerCase() === "paid") {
    const { keepAlive } = await import("@/lib/background.server");
    const { settleOxapay } = await import("@/lib/payments/oxapay-settle.server");
    // Settlement re-checks the payment with OxaPay before marking anything paid.
    await keepAlive(settleOxapay(parsed.data.track_id).catch(() => ({ ok: false })));
  }
  return new Response("ok", { status: 200, headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/public/oxapay/webhook")({ server: { handlers: { POST: ({ request }) => receive(request) } } });
