import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const schema = z.object({ invoice_id: z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/), status: z.string().optional() }).passthrough();

async function receive(request: Request) {
  const raw = await request.text();
  if (raw.length > 20000) return new Response("Payload too large", { status: 413 });
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad request", { status: 400 }); }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
  const { quickcashConfig, verifyQuickCashSignature } = await import("@/lib/quickcash.server");
  const cfg = quickcashConfig(await loadPaymentSettings());
  // Signature is checked when a webhook secret is saved; settlement always re-verifies with QuickCash.
  const secret = cfg.webhookSecret || cfg.apiSecret;
  if (secret && !(await verifyQuickCashSignature(raw, request.headers.get("x-quickcash-signature"), request.headers.get("x-quickcash-timestamp"), secret))) {
    return new Response("Invalid signature", { status: 401 });
  }
  if ((parsed.data.status ?? "").toLowerCase() === "success") {
    const { keepAlive } = await import("@/lib/background.server");
    const { settleQuickCash } = await import("@/lib/payments/quickcash-settle.server");
    await keepAlive(settleQuickCash(parsed.data.invoice_id).catch(() => ({ ok: false })));
  }
  return new Response("ok", { status: 200, headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/public/quickcash/webhook")({ server: { handlers: { POST: ({ request }) => receive(request) } } });
