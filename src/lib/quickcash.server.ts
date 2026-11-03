import { z } from "zod";

const BASE = "https://gomkltbocazivutvmzbu.supabase.co/functions/v1";

export function quickcashConfig(settings: Record<string, string>) {
  const publicKey = (settings["__quickcash_public_key"] || process.env["QUICKCASH_KEY"] || "").trim();
  const apiSecret = (settings["__quickcash_api_secret"] || process.env["QUICKCASH_API_SECRET"] || "").trim();
  const webhookSecret = (settings["__quickcash_webhook_secret"] || process.env["QUICKCASH_WEBHOOK_SECRET"] || "").trim();
  const rate = Number(settings["bdt_rate"] || settings["dollar_rate"] || 130);
  const ready = !!publicKey && !!apiSecret;
  const testMode = publicKey.startsWith("pk_test_");
  return {
    publicKey, apiSecret, webhookSecret, ready, testMode,
    // Test keys create TEST invoices (not real money) — never enable customer checkout with them.
    enabled: ready && !testMode && settings["quickcash_enabled"] === "1",
    rate: Number.isFinite(rate) && rate > 0 ? rate : 130,
  };
}
export type QuickCashConfig = ReturnType<typeof quickcashConfig>;

async function call(cfg: QuickCashConfig, path: string, init: { method: "GET" | "POST"; body?: unknown; auth?: boolean }) {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (init.auth !== false) { headers["Authorization"] = `Bearer ${cfg.publicKey}`; headers["X-Api-Secret"] = cfg.apiSecret; }
    const res = await fetch(`${BASE}${path}`, {
      method: init.method, headers, body: init.body ? JSON.stringify(init.body) : null,
      signal: AbortSignal.timeout(20000), redirect: "manual",
    });
    const json: unknown = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, json };
  } catch (e) {
    console.error("[quickcash] request failed:", e);
    return { status: 0, ok: false, json: null };
  }
}

function errorMessage(status: number, json: unknown) {
  const msg = z.object({ error: z.string().optional(), message: z.string().optional() }).safeParse(json);
  const detail = msg.success ? (msg.data.error || msg.data.message || "") : "";
  if (status === 401) return "QuickCash rejected the API key or secret (missing, invalid or revoked).";
  if (status === 402) return "QuickCash plan expired or monthly transaction limit reached.";
  if (status === 403) return "QuickCash merchant suspended or this server's IP is not whitelisted.";
  if (status === 429) return "QuickCash rate limit exceeded — try again in a minute.";
  if (status === 0) return "QuickCash is temporarily unreachable.";
  return `QuickCash error (HTTP ${status})${detail ? `: ${detail.slice(0, 160)}` : ""}.`;
}

const checkoutUrl = z.string().url().refine((v) => new URL(v).protocol === "https:");

export async function createQuickCashPayment(cfg: QuickCashConfig, input: {
  amount: number; orderNo: string; name: string; email: string; phone?: string | undefined; callbackUrl: string; returnUrl: string;
}) {
  const r = await call(cfg, "/create-payment", {
    method: "POST",
    body: {
      amount: input.amount, reference: input.orderNo, customer_name: input.name, customer_email: input.email,
      ...(input.phone ? { customer_phone: input.phone } : {}),
      callback_url: input.callbackUrl, return_url: input.returnUrl, metadata: { order_no: input.orderNo },
    },
  });
  const parsed = z.object({ success: z.literal(true), invoice_id: z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/), checkout_url: checkoutUrl }).safeParse(r.json);
  if (!r.ok || !parsed.success) return { ok: false as const, error: r.ok ? "QuickCash returned an invalid checkout." : errorMessage(r.status, r.json) };
  return { ok: true as const, invoiceId: parsed.data.invoice_id, url: parsed.data.checkout_url };
}

const statusSchema = z.object({
  invoice_id: z.string(),
  amount: z.coerce.number().finite(),
  status: z.string(),
  trx_id: z.string().nullish(),
});

export async function getQuickCashStatus(cfg: QuickCashConfig, invoiceId: string) {
  const r = await call(cfg, `/payment-status?invoice_id=${encodeURIComponent(invoiceId)}`, { method: "GET", auth: false });
  const parsed = statusSchema.safeParse(r.json);
  if (!r.ok || !parsed.success || parsed.data.invoice_id !== invoiceId) return { ok: false as const };
  return { ok: true as const, info: parsed.data };
}

/** Connection test: an authenticated lookup of a non-existent invoice. */
export async function testQuickCash(cfg: QuickCashConfig) {
  if (!cfg.publicKey) return { ok: false, message: "Public API key (pk_…) has not been saved." };
  if (!cfg.apiSecret) return { ok: false, message: "API secret (sk_…) has not been saved." };
  const r = await call(cfg, "/merchant-order?id=INVCONNECTIONTEST", { method: "GET" });
  if ([401, 402, 403, 429].includes(r.status) || r.status === 0 || r.status >= 500) return { ok: false, message: errorMessage(r.status, r.json) };
  if (r.ok || r.status === 404 || r.status === 400) {
    return { ok: true, message: cfg.testMode ? "Test key accepted — connection works (test mode)." : "Connected — QuickCash accepted your API key and secret." };
  }
  return { ok: false, message: errorMessage(r.status, r.json) };
}

/** HMAC-SHA256(secret, timestamp + "." + rawBody), hex; rejects >5 min old. */
export async function verifyQuickCashSignature(rawBody: string, signature: string | null, timestamp: string | null, secret: string) {
  const ts = Number(timestamp);
  if (!signature || !ts || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  const got = signature.trim().toLowerCase();
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
