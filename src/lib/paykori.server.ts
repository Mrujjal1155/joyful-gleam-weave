// Server-only Pay Kori gateway helper. Base: https://checkout.paykori.online/api/
// The API key never leaves the server, and a redirect/webhook is never trusted:
// every credit is confirmed through payment/verify and the amount is checked.

const DEFAULT_BASE = "https://checkout.paykori.online/api";

export type PaykoriConfig = { enabled: boolean; ready: boolean; base: string; apiKey: string; rate: number };

export function paykoriConfig(s: Record<string, string>): PaykoriConfig {
  const apiKey = (s["paykori_api_key"] || process.env["PAYKORI_API_KEY"] || "").trim();
  const base = (s["paykori_base"] || DEFAULT_BASE).trim().replace(/\/+$/, "");
  const rate = Number(s["bdt_rate"] || 130) || 130;
  const ready = !!apiKey;
  return { enabled: ready && s["paykori_enabled"] === "1", ready, base, apiKey, rate };
}

async function call(cfg: PaykoriConfig, path: string, body: unknown) {
  let res: Response;
  try {
    res = await fetch(`${cfg.base}/${path}`, {
      method: "POST",
      headers: { "API-KEY": cfg.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { ok: false as const, status: 0, json: null as Record<string, unknown> | null, text: "" };
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, json, text };
}

function str(o: Record<string, unknown> | null | undefined, keys: string[]): string | null {
  for (const k of keys) {
    const v = o?.[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return null;
}

function msgOf(json: Record<string, unknown> | null, fallback: string) {
  return (str(json, ["message", "error", "msg"]) ?? fallback).slice(0, 200);
}

export async function createPayment(
  cfg: PaykoriConfig,
  input: { amountBdt: number; successUrl: string; cancelUrl: string; email: string; phone?: string; orderNo: string; name: string },
) {
  const r = await call(cfg, "payment/create", {
    amount: input.amountBdt.toFixed(2),
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    full_name: input.name,
    email: input.email,
    phone: input.phone ?? "",
    order_id: input.orderNo,
    metadata: { order_id: input.orderNo, email: input.email, phone: input.phone ?? "" },
  });
  const url = str(r.json, ["payment_url", "paymentURL", "url", "redirect_url", "checkout_url"]) ??
    str((r.json?.["data"] as Record<string, unknown>) ?? null, ["payment_url", "url"]);
  if (!url) {
    console.error(`PayKori create failed [${r.status}]: ${r.text.slice(0, 300)}`);
    return {
      ok: false as const,
      error: r.status === 0 ? "Pay Kori is unreachable. Please try again." : msgOf(r.json, `Pay Kori could not start the payment (HTTP ${r.status}).`),
    };
  }
  return { ok: true as const, url };
}

export type PaykoriVerify = { status: string; amount: number; orderId: string | null; transactionId: string; method: string };

export async function verifyPayment(cfg: PaykoriConfig, transactionId: string) {
  const r = await call(cfg, "payment/verify", { transaction_id: transactionId });
  if (!r.json) {
    return { ok: false as const, error: r.status === 0 ? "Pay Kori is unreachable." : `Pay Kori verify failed (HTTP ${r.status}).` };
  }
  const d = (r.json["data"] as Record<string, unknown>) ?? r.json;
  const meta = (d["metadata"] as Record<string, unknown>) ?? (r.json["metadata"] as Record<string, unknown>) ?? null;
  const info: PaykoriVerify = {
    status: (str(d, ["status", "payment_status"]) ?? str(r.json, ["status"]) ?? "").toLowerCase(),
    amount: Number(str(d, ["amount", "paymentAmount", "payment_amount", "charged_amount"]) ?? 0) || 0,
    orderId: str(meta, ["order_id"]) ?? str(d, ["order_id"]),
    transactionId: str(d, ["transaction_id", "transactionId", "trx_id"]) ?? transactionId,
    method: str(d, ["payment_method", "paymentMethod"]) ?? "",
  };
  return { ok: true as const, info };
}

export function isPaykoriPaid(status: string) {
  return ["completed", "complete", "success", "successful", "paid"].includes(status.toLowerCase());
}

/** Checks the API key against the live gateway without creating a payment. */
export async function testConnection(cfg: PaykoriConfig) {
  if (!cfg.apiKey) return { ok: false, message: "API key is empty." };
  const r = await call(cfg, "payment/verify", { transaction_id: "CONNECTION-TEST" });
  if (r.status === 0) return { ok: false, message: "Pay Kori server is unreachable." };
  if (r.status === 401 || r.status === 403) return { ok: false, message: "API key was rejected by Pay Kori." };
  if (!r.json) return { ok: false, message: `API key rejected or gateway error (HTTP ${r.status}).` };
  const m = msgOf(r.json, "").toLowerCase();
  if (/api.?key|unauthori[sz]ed|invalid key|forbidden/.test(m)) return { ok: false, message: "API key was rejected by Pay Kori." };
  return { ok: true, message: "Connected — Pay Kori accepted the API key." };
}
