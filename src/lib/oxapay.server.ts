import { z } from "zod";

/** OxaPay crypto gateway (https://docs.oxapay.com). Invoices are priced in USD. */
const API = "https://api.oxapay.com/v1";

export function oxapayConfig(settings: Record<string, string>) {
  const apiKey = (settings["__oxapay_api_key"] || process.env["OXAPAY_MERCHANT_API_KEY"] || "").trim();
  return { apiKey, ready: !!apiKey, enabled: !!apiKey && settings["oxapay_enabled"] === "1" };
}
export type OxaConfig = ReturnType<typeof oxapayConfig>;

async function call(cfg: OxaConfig, method: "GET" | "POST", path: string, body?: unknown) {
  try {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { "Content-Type": "application/json", merchant_api_key: cfg.apiKey },
      body: body === undefined ? null : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
      redirect: "manual",
    });
    if (res.status >= 300 && res.status < 400) return { status: res.status, ok: false, json: null as unknown };
    const json: unknown = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, json };
  } catch (e) {
    console.error("[oxapay] request failed:", e);
    return { status: 0, ok: false, json: null as unknown };
  }
}

const createSchema = z.object({
  status: z.literal(200),
  data: z.object({ track_id: z.coerce.string().regex(/^[A-Za-z0-9_-]{1,64}$/), payment_url: z.string().url() }),
});

export async function createOxaInvoice(cfg: OxaConfig, input: { amountUsd: number; email: string; orderNo: string; description: string; returnUrl: string; callbackUrl: string }) {
  const r = await call(cfg, "POST", "/payment/invoice", {
    amount: input.amountUsd,
    currency: "USD",
    lifetime: 60,
    fee_paid_by_payer: 0,
    under_paid_coverage: 0,
    mixed_payment: true,
    callback_url: input.callbackUrl,
    return_url: input.returnUrl,
    email: input.email,
    order_id: input.orderNo,
    description: input.description.slice(0, 200),
    sandbox: false,
  });
  const parsed = createSchema.safeParse(r.json);
  if (!r.ok || !parsed.success) return { ok: false as const, error: "OxaPay could not create the invoice. Check the merchant API key." };
  const url = new URL(parsed.data.data.payment_url);
  if (!/(^|\.)oxapay\.com$/i.test(url.hostname)) return { ok: false as const, error: "OxaPay returned an invalid payment link." };
  url.protocol = "https:";
  return { ok: true as const, url: url.href, trackId: parsed.data.data.track_id };
}

const infoSchema = z.object({
  data: z.object({
    track_id: z.coerce.string(),
    type: z.string().optional(),
    amount: z.coerce.number().finite(),
    currency: z.string(),
    status: z.string(),
    order_id: z.string().nullish(),
  }).passthrough(),
});

export async function getOxaPayment(cfg: OxaConfig, trackId: string) {
  const r = await call(cfg, "GET", `/payment/${encodeURIComponent(trackId)}`);
  const parsed = infoSchema.safeParse(r.json);
  if (!r.ok || !parsed.success || parsed.data.data.track_id !== trackId) return { ok: false as const };
  return { ok: true as const, info: parsed.data.data };
}

/** Webhook HMAC: hex HMAC-SHA512(merchant API key, raw body), header "HMAC". */
export async function verifyOxaHmac(cfg: OxaConfig, raw: string, header: string | null) {
  if (!header || !cfg.apiKey) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(cfg.apiKey), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
  const given = header.trim().toLowerCase();
  if (given.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

export async function testOxapay(cfg: OxaConfig) {
  if (!cfg.ready) return { ok: false, message: "OxaPay merchant API key has not been saved yet." };
  // An unknown track ID returns a key-specific error; a bad key is rejected outright.
  const r = await call(cfg, "GET", "/payment/0");
  const j = (r.json ?? {}) as { status?: number; message?: string; error?: { key?: string; message?: string } };
  const text = `${j.message ?? ""} ${j.error?.key ?? ""} ${j.error?.message ?? ""}`.toLowerCase();
  if (r.status === 0) return { ok: false, message: "OxaPay is temporarily unreachable." };
  if (/api[_ ]?key|merchant/.test(text) && /invalid|not valid|wrong|unauthor/.test(text)) return { ok: false, message: "OxaPay rejected the merchant API key." };
  if (r.status === 401 || r.status === 403) return { ok: false, message: "OxaPay rejected the merchant API key." };
  if (r.ok || r.status === 400 || r.status === 404 || r.status === 422) return { ok: true, message: "Connection accepted — the merchant API key works." };
  return { ok: false, message: `Connection could not be confirmed (HTTP ${r.status}).` };
}
