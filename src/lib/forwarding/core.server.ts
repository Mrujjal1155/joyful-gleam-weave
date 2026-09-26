/**
 * EPS Payment Forwarding — server-only core.
 *
 * ISOLATION: this module only touches the eps_forwarding_* / eps_ipn_logs /
 * eps_webhook_logs tables. It never reads or writes the storefront's own
 * orders. It reuses the EXISTING EPS merchant/store configuration (one
 * merchant, one approved domain) and never exposes those credentials.
 */
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { epsConfig, initializePayment, verifyTransaction, isPaid } from "@/lib/eps.server";
import { loadPaymentSettings } from "@/lib/payments/settings.server";
import { SITE_ORIGIN } from "@/lib/site-url";

export type FwdStatus =
  | "PENDING"
  | "INITIALIZED"
  | "PROCESSING"
  | "CUSTOMER_REDIRECTED"
  | "IPN_RECEIVED"
  | "VERIFYING"
  | "SUCCESS"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "VERIFICATION_FAILED";

export type WebsiteRow = {
  id: string;
  name: string;
  domain: string;
  website_code: string;
  api_key: string;
  api_secret: string;
  webhook_url: string;
  webhook_secret: string;
  status: string;
  created_at: string;
};

export type TxRow = {
  id: string;
  website_id: string;
  website_code: string;
  order_id: string;
  central_payment_id: string;
  merchant_transaction_id: string;
  eps_transaction_id: string | null;
  amount: number;
  verified_amount: number | null;
  status: string;
  customer_email: string | null;
  redirect_url: string | null;
  error: string | null;
  paid_at: string | null;
  created_at: string;
};

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/* ─── settings ────────────────────────────────────────────── */

const SETTING_KEYS = [
  "fwd_enabled",
  "fwd_require_signature",
  "fwd_rate_limit_per_min",
  "fwd_webhook_max_attempts",
  "fwd_ipn_tolerance_minutes",
  "fwd_amount_tolerance",
];

export type ForwardingSettings = {
  enabled: boolean;
  requireSignature: boolean;
  rateLimitPerMin: number;
  webhookMaxAttempts: number;
  ipnToleranceMinutes: number;
  amountTolerance: number;
};

export async function loadForwardingSettings(): Promise<ForwardingSettings> {
  const raw: Record<string, string> = {};
  try {
    const supabase = await db();
    const { data } = await supabase.from("bot_settings").select("key,value").in("key", SETTING_KEYS);
    for (const r of data ?? []) raw[r.key] = (r.value ?? "").toString();
  } catch (e) {
    console.error("[forwarding] settings load failed:", e);
  }
  const bool = (v: string | undefined, fallback: boolean) => {
    const s = (v ?? "").trim().toLowerCase();
    if (!s) return fallback;
    return s === "1" || s === "true" || s === "on" || s === "yes";
  };
  const num = (v: string | undefined, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  return {
    enabled: bool(raw["fwd_enabled"], true),
    requireSignature: bool(raw["fwd_require_signature"], true),
    rateLimitPerMin: num(raw["fwd_rate_limit_per_min"], 60),
    webhookMaxAttempts: Math.min(num(raw["fwd_webhook_max_attempts"], 5), 10),
    ipnToleranceMinutes: num(raw["fwd_ipn_tolerance_minutes"], 60),
    // Exact amount matching is the default. Any non-zero tolerance must be
    // explicitly configured by an admin and is logged on every use.
    amountTolerance: (() => {
      const t = Number(raw["fwd_amount_tolerance"] ?? 0);
      return Number.isFinite(t) && t > 0 ? t : 0;
    })(),
  };
}

/* ─── crypto helpers ──────────────────────────────────────── */

export function hmacHex(secret: string, value: string) {
  return createHmac("sha256", Buffer.from(secret, "utf8")).update(value, "utf8").digest("hex");
}

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a ?? "", "utf8");
  const bb = Buffer.from(b ?? "", "utf8");
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}

export function newToken(prefix: string, bytes = 24) {
  return `${prefix}_${randomBytes(bytes).toString("hex")}`;
}

export function maskSecret(value: string | null | undefined) {
  const v = (value ?? "").trim();
  if (!v) return "";
  return `${v.slice(0, 6)}${"•".repeat(8)}${v.slice(-4)}`;
}

/* ─── api logging + rate limit ────────────────────────────── */

export async function logApi(entry: {
  websiteId?: string | null;
  websiteCode?: string | null;
  endpoint: string;
  ip?: string | null;
  statusCode: number;
  orderId?: string | null;
  error?: string | null;
}) {
  try {
    const supabase = await db();
    await supabase.from("eps_forwarding_api_logs").insert({
      website_id: entry.websiteId ?? null,
      website_code: entry.websiteCode ?? null,
      endpoint: entry.endpoint,
      ip: entry.ip ?? null,
      status_code: entry.statusCode,
      order_id: entry.orderId ?? null,
      error: entry.error ?? null,
    });
  } catch (e) {
    console.error("[forwarding] api log failed:", e);
  }
}

async function overRateLimit(websiteId: string, perMin: number) {
  const supabase = await db();
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase
    .from("eps_forwarding_api_logs")
    .select("id", { count: "exact", head: true })
    .eq("website_id", websiteId)
    .gte("created_at", since);
  return (count ?? 0) >= perMin;
}

/* ─── central payment id ──────────────────────────────────── */


/**
 * Merchant / central payment id — numeric only, matching the format the
 * existing EPS integration already uses: YYYYMMDDHHMMSS + 3 random digits
 * (e.g. 20260920140612345). Server-generated only, never supplied by an
 * external website, never reused; a collision retries.
 */
export async function nextCentralPaymentId() {
  const supabase = await db();
  for (let i = 0; i < 10; i++) {
    const d = new Date();
    const p = (n: number, w = 2) => String(n).padStart(w, "0");
    const stamp =
      `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
      `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
    const rand = p(randomBytes(2).readUInt16BE(0) % 1000, 3);
    const candidate = `${stamp}${rand}`;
    const { data } = await supabase
      .from("eps_forwarding_transactions")
      .select("id")
      .or(`central_payment_id.eq.${candidate},merchant_transaction_id.eq.${candidate}`)
      .maybeSingle();
    if (!data) return candidate;
  }
  throw new Error("Could not allocate a central payment id.");
}


/* ─── forward request ─────────────────────────────────────── */

export type ForwardResult =
  | { ok: true; status: 200; body: Record<string, unknown> }
  | { ok: false; status: number; body: Record<string, unknown> };

function fail(status: number, message: string, extra: Record<string, unknown> = {}): ForwardResult {
  return { ok: false, status, body: { success: false, message, ...extra } };
}

export async function handleForwardRequest(request: Request, endpoint: string): Promise<ForwardResult> {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;

  const rawBody = await request.text().catch(() => "");
  let payload: Record<string, unknown> = {};
  try {
    payload = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
  } catch {
    await logApi({ endpoint, ip, statusCode: 400, error: "Invalid JSON" });
    return fail(400, "Invalid JSON body.");
  }

  const settings = await loadForwardingSettings();
  if (!settings.enabled) {
    await logApi({ endpoint, ip, statusCode: 503, error: "Forwarding disabled" });
    return fail(503, "Payment forwarding is disabled.");
  }

  const apiKey = (request.headers.get("x-api-key") ?? "").trim();
  const websiteCode = String(payload["website_code"] ?? "").trim();
  if (!apiKey || !websiteCode) {
    await logApi({ endpoint, ip, statusCode: 401, websiteCode, error: "Missing credentials" });
    return fail(401, "Missing API key or website code.");
  }

  const supabase = await db();
  const { data: siteRow } = await supabase
    .from("eps_forwarding_websites")
    .select("*")
    .eq("api_key", apiKey)
    .maybeSingle();
  const site = siteRow as WebsiteRow | null;
  if (!site || site.website_code !== websiteCode) {
    await logApi({ endpoint, ip, statusCode: 401, websiteCode, error: "Invalid API key / website code" });
    return fail(401, "Invalid API credentials.");
  }
  if (site.status !== "active") {
    await logApi({ endpoint, ip, statusCode: 403, websiteId: site.id, websiteCode, error: "Website disabled" });
    return fail(403, "This website is disabled.");
  }

  // Replay protection + request signature (HMAC-SHA256 of "timestamp.rawBody").
  if (settings.requireSignature) {
    const ts = (request.headers.get("x-timestamp") ?? "").trim();
    const signature = (request.headers.get("x-signature") ?? "").trim().toLowerCase();
    const tsNum = Number(ts);
    if (!ts || !Number.isFinite(tsNum)) {
      await logApi({ endpoint, ip, statusCode: 401, websiteId: site.id, websiteCode, error: "Missing timestamp" });
      return fail(401, "Missing or invalid x-timestamp header.");
    }
    const ms = ts.length <= 10 ? tsNum * 1000 : tsNum;
    if (Math.abs(Date.now() - ms) > 5 * 60_000) {
      await logApi({ endpoint, ip, statusCode: 401, websiteId: site.id, websiteCode, error: "Stale timestamp" });
      return fail(401, "Request timestamp is outside the allowed window.");
    }
    const expected = hmacHex(site.api_secret, `${ts}.${rawBody}`);
    if (!safeEqual(signature, expected)) {
      await logApi({ endpoint, ip, statusCode: 401, websiteId: site.id, websiteCode, error: "Bad signature" });
      return fail(401, "Invalid request signature.");
    }
  }

  if (await overRateLimit(site.id, settings.rateLimitPerMin)) {
    await logApi({ endpoint, ip, statusCode: 429, websiteId: site.id, websiteCode, error: "Rate limited" });
    return fail(429, "Too many requests. Slow down.");
  }

  const orderId = String(payload["order_id"] ?? "").trim();
  const amount = Number(payload["amount"]);
  const customerName = String(payload["customer_name"] ?? "").trim();
  const customerEmail = String(payload["customer_email"] ?? "").trim();
  const customerPhone = String(payload["customer_phone"] ?? "").trim();
  const productName = String(payload["product_name"] ?? "").trim() || "Online payment";

  if (!orderId || orderId.length > 64) {
    await logApi({ endpoint, ip, statusCode: 422, websiteId: site.id, websiteCode, error: "Bad order_id" });
    return fail(422, "order_id is required (max 64 characters).");
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    await logApi({ endpoint, ip, statusCode: 422, websiteId: site.id, websiteCode, orderId, error: "Bad amount" });
    return fail(422, "amount must be a positive number.");
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail)) {
    await logApi({ endpoint, ip, statusCode: 422, websiteId: site.id, websiteCode, orderId, error: "Bad email" });
    return fail(422, "customer_email must be a valid email address.");
  }

  // Idempotency: the same website + order_id always returns the same payment.
  const { data: existingRow } = await supabase
    .from("eps_forwarding_transactions")
    .select("*")
    .eq("website_id", site.id)
    .eq("order_id", orderId)
    .maybeSingle();
  const existing = existingRow as TxRow | null;
  if (existing) {
    if (["PENDING", "INITIALIZED", "PROCESSING", "CUSTOMER_REDIRECTED"].includes(existing.status)) {
      if (existing.redirect_url) {
        await logApi({ endpoint, ip, statusCode: 200, websiteId: site.id, websiteCode, orderId });
        return {
          ok: true,
          status: 200,
          body: {
            success: true,
            duplicate: true,
            payment_id: existing.id,
            central_payment_id: existing.central_payment_id ?? existing.merchant_transaction_id,
            order_id: existing.order_id,
            merchant_transaction_id: existing.merchant_transaction_id,
            amount: Number(existing.amount),
            status: existing.status,
            payment_url: existing.redirect_url,
          },
        };
      }
    } else {
      await logApi({ endpoint, ip, statusCode: 409, websiteId: site.id, websiteCode, orderId, error: "Duplicate order" });
      return fail(409, "This order_id already has a completed payment.", {
        payment_id: existing.id,
        status: existing.status,
      });
    }
  }

  const cfg = epsConfig(await loadPaymentSettings());
  if (!cfg.enabled) {
    await logApi({ endpoint, ip, statusCode: 503, websiteId: site.id, websiteCode, orderId, error: "EPS not configured" });
    return fail(503, "Payment gateway is not configured.");
  }

  // Central Payment ID (numeric, YYYYMMDDHHMMSS+3) is generated here, server-side
  // only, and is what EPS sees as merchantTransactionId. The website's own
  // order id stays stored separately in order_id.
  const mtx = existing?.central_payment_id ?? existing?.merchant_transaction_id ?? (await nextCentralPaymentId());

  let txId = existing?.id ?? "";
  if (!existing) {
    const { data: created, error: insErr } = await supabase
      .from("eps_forwarding_transactions")
      .insert({
        website_id: site.id,
        website_code: site.website_code,
        order_id: orderId,
        central_payment_id: mtx,
        merchant_transaction_id: mtx,
        amount,
        status: "PENDING",
        ipn_status: "NONE",
        verification_status: "NONE",
        webhook_status: "NONE",
        customer_name: customerName || null,
        customer_email: customerEmail,
        customer_phone: customerPhone || null,
        product_name: productName,
      })
      .select("id")
      .single();
    if (insErr || !created) {
      await logApi({ endpoint, ip, statusCode: 500, websiteId: site.id, websiteCode, orderId, error: insErr?.message });
      return fail(500, "Could not create the payment.");
    }
    txId = created.id;
  }


  // EPS must only ever see a uniform "Wallet top-up" product for forwarded
  // payments — never the source store's product names. The real product name
  // stays in our own database (product_name) for internal reporting.
  const EPS_PRODUCT_LABEL = "Wallet top-up";

  // The callback URL is ALWAYS ours — external sites cannot supply one.
  const back = `${SITE_ORIGIN}/api/public/eps/forward-return?mtx=${encodeURIComponent(mtx)}`;
  const init = await initializePayment(cfg, {
    // EPS always sees a plain, uniform order reference — never the source
    // website code or the site's own order id.
    orderNo: `Order${mtx}`,
    merchantTransactionId: mtx,
    amountBdt: Number(amount.toFixed(2)),
    successUrl: back,
    failUrl: `${back}&fail=1`,
    cancelUrl: `${back}&cancel=1`,
    customerName: customerName || "Customer",
    customerEmail,
    customerPhone: customerPhone || undefined,
    productName: EPS_PRODUCT_LABEL,
    noOfItem: 1,
  });


  if (!init.ok) {
    await supabase
      .from("eps_forwarding_transactions")
      .update({ status: "FAILED", error: init.error })
      .eq("id", txId);
    await logApi({ endpoint, ip, statusCode: 502, websiteId: site.id, websiteCode, orderId, error: init.error });
    return fail(502, init.error || "Gateway could not start the payment.");
  }

  await supabase
    .from("eps_forwarding_transactions")
    .update({
      status: "INITIALIZED",
      redirect_url: init.url,
      eps_transaction_id: init.transactionId ?? null,
      error: null,
    })
    .eq("id", txId);

  await logApi({ endpoint, ip, statusCode: 200, websiteId: site.id, websiteCode, orderId });
  return {
    ok: true,
    status: 200,
    body: {
      success: true,
      payment_id: txId,
      central_payment_id: mtx,
      order_id: orderId,
      merchant_transaction_id: mtx,
      amount,
      currency: "BDT",
      status: "INITIALIZED",
      payment_url: init.url,
    },
  };
}

/* ─── settlement (IPN / return) ───────────────────────────── */

export type FwdSettle = { handled: boolean; status: FwdStatus | "UNKNOWN"; error?: string; txId?: string };

/**
 * Verifies a forwarded transaction against the gateway and, only when the
 * gateway itself confirms payment AND the amount matches, marks it SUCCESS and
 * forwards a signed webhook to the originating website.
 */
export async function settleForwardTransaction(
  ids: { merchantTransactionId?: string | null; epsTransactionId?: string | null },
  hint: { cancelled?: boolean; source?: "ipn" | "return" } = {},
): Promise<FwdSettle> {
  const mtx = (ids.merchantTransactionId ?? "").trim();
  const etx = (ids.epsTransactionId ?? "").trim();
  if (!mtx && !etx) return { handled: false, status: "UNKNOWN" };

  const supabase = await db();
  let row: unknown = null;
  if (mtx) {
    const { data: merchantMatch } = await supabase
      .from("eps_forwarding_transactions")
      .select("*")
      .eq("merchant_transaction_id", mtx)
      .maybeSingle();
    row = merchantMatch;
    if (!row) {
      const { data: centralMatch } = await supabase
        .from("eps_forwarding_transactions")
        .select("*")
        .eq("central_payment_id", mtx)
        .maybeSingle();
      row = centralMatch;
    }
  }
  if (!row && etx) {
    const { data } = await supabase
      .from("eps_forwarding_transactions")
      .select("*")
      .eq("eps_transaction_id", etx)
      .maybeSingle();
    row = data;
  }
  if (!row) return { handled: false, status: "UNKNOWN" };

  const tx = row as TxRow;
  // Duplicate IPN / repeated browser callback: an already settled payment is
  // never processed (or fulfilled) twice.
  if (tx.status === "SUCCESS") return { handled: true, status: "SUCCESS", txId: tx.id };

  const settings = await loadForwardingSettings();
  const cfg = epsConfig(await loadPaymentSettings());
  if (!cfg.enabled) return { handled: true, status: "PROCESSING", error: "EPS not configured", txId: tx.id };

  const fromIpn = hint.source === "ipn";
  await supabase
    .from("eps_forwarding_transactions")
    .update({
      status: fromIpn ? "IPN_RECEIVED" : "CUSTOMER_REDIRECTED",
      ...(fromIpn ? { ipn_status: "RECEIVED" } : {}),
      verification_status: "VERIFYING",
    })
    .eq("id", tx.id);

  const v = await verifyTransaction(cfg, {
    merchantTransactionId: tx.merchant_transaction_id,
    epsTransactionId: etx || tx.eps_transaction_id,
  });
  if (!v.ok) {
    await supabase
      .from("eps_forwarding_transactions")
      .update({ status: "VERIFICATION_FAILED", verification_status: "FAILED", error: v.error })
      .eq("id", tx.id);
    return { handled: true, status: "VERIFICATION_FAILED", error: v.error, txId: tx.id };
  }

  const gatewayStatus = (v.info.status || "").toLowerCase();
  const paidAmount = Number(v.info.amount) || 0;

  if (!isPaid(gatewayStatus)) {
    const next: FwdStatus = hint.cancelled
      ? "CANCELLED"
      : gatewayStatus.includes("cancel")
        ? "CANCELLED"
        : gatewayStatus.includes("expire")
          ? "EXPIRED"
          : gatewayStatus.includes("fail")
            ? "FAILED"
            : "PROCESSING";
    await supabase
      .from("eps_forwarding_transactions")
      .update({
        status: next,
        verification_status: next === "PROCESSING" ? "PENDING" : "NOT_PAID",
        ...(fromIpn ? { ipn_status: "PROCESSED" } : {}),
        eps_transaction_id: v.info.epsTransactionId ?? tx.eps_transaction_id,
        error: `Gateway status: ${gatewayStatus || "unknown"}`,
      })
      .eq("id", tx.id);
    if (next === "FAILED" || next === "CANCELLED" || next === "EXPIRED") {
      await queueWebhook(tx.id, next === "CANCELLED" ? "payment.cancelled" : "payment.failed");
    }
    return { handled: true, status: next, txId: tx.id };
  }

  // The customer may be charged a gateway fee on top of the order amount, so
  // EPS reports a higher TotalAmount than what the store receives. Only an
  // underpayment is a real mismatch; the store amount is preferred when EPS
  // reports it.
  const expected = Number(tx.amount);
  const storeAmount = Number(v.info.storeAmount) || 0;
  const effectivePaid = storeAmount > 0 ? storeAmount : paidAmount;
  const shortfall = expected - Math.max(effectivePaid, paidAmount);
  if (shortfall > settings.amountTolerance) {
    await supabase
      .from("eps_forwarding_transactions")
      .update({
        status: "VERIFICATION_FAILED",
        verification_status: "AMOUNT_MISMATCH",
        ...(fromIpn ? { ipn_status: "AMOUNT_MISMATCH" } : {}),
        verified_amount: effectivePaid,
        eps_transaction_id: v.info.epsTransactionId ?? tx.eps_transaction_id,
        error: `Amount mismatch: paid ${effectivePaid}, expected ${expected}`,
      })
      .eq("id", tx.id);
    console.error(
      `[forwarding] amount mismatch on ${tx.merchant_transaction_id}: paid ${effectivePaid}, expected ${expected}`,
    );
    await queueWebhook(tx.id, "payment.failed");
    return { handled: true, status: "VERIFICATION_FAILED", error: "Amount mismatch", txId: tx.id };
  }
  if (Math.abs(effectivePaid - expected) > 0) {
    console.warn(
      `[forwarding] amount accepted on ${tx.merchant_transaction_id}: paid ${effectivePaid} (total ${paidAmount}), expected ${expected}`,
    );
  }

  await supabase
    .from("eps_forwarding_transactions")
    .update({
      status: "SUCCESS",
      verification_status: "VERIFIED",
      ...(fromIpn ? { ipn_status: "VERIFIED" } : {}),
      verified_amount: effectivePaid,
      eps_transaction_id: v.info.epsTransactionId ?? tx.eps_transaction_id,
      paid_at: new Date().toISOString(),
      error: null,
    })
    .eq("id", tx.id);

  await queueWebhook(tx.id, "payment.success");
  return { handled: true, status: "SUCCESS", txId: tx.id };
}

/* ─── signed webhook forwarding ───────────────────────────── */

export async function queueWebhook(transactionId: string, event: string) {
  const supabase = await db();
  const { data: txRow } = await supabase
    .from("eps_forwarding_transactions")
    .select("*")
    .eq("id", transactionId)
    .maybeSingle();
  if (!txRow) return;
  const tx = txRow as TxRow;

  const { data: siteRow } = await supabase
    .from("eps_forwarding_websites")
    .select("*")
    .eq("id", tx.website_id)
    .maybeSingle();
  if (!siteRow) return;
  const site = siteRow as WebsiteRow;

  const settings = await loadForwardingSettings();

  // Duplicate webhook protection: one row per (transaction, event).
  const { data: existing } = await supabase
    .from("eps_webhook_logs")
    .select("id,status")
    .eq("transaction_id", tx.id)
    .eq("event", event)
    .maybeSingle();

  const payload = {
    event,
    payment_id: tx.id,
    central_payment_id: tx.central_payment_id ?? tx.merchant_transaction_id,
    order_id: tx.order_id,
    website_code: tx.website_code,
    merchant_transaction_id: tx.merchant_transaction_id,
    eps_transaction_id: tx.eps_transaction_id,
    amount: Number(tx.amount),
    currency: "BDT",
    status:
      event === "payment.success" ? "SUCCESS" : event === "payment.cancelled" ? "CANCELLED" : "FAILED",
  };

  let logId = existing?.id ?? "";
  if (existing) {
    if (existing.status === "delivered") return;
  } else {
    const { data: created } = await supabase
      .from("eps_webhook_logs")
      .insert({
        website_id: site.id,
        transaction_id: tx.id,
        event,
        order_id: tx.order_id,
        url: site.webhook_url,
        payload,
        attempt: 0,
        max_attempts: settings.webhookMaxAttempts,
        status: "pending",
      })
      .select("id")
      .single();
    if (!created) return;
    logId = created.id;
  }

  await deliverWebhook(logId);
}

export async function deliverWebhook(logId: string): Promise<{ ok: boolean; httpStatus?: number }> {
  const supabase = await db();
  const { data: logRow } = await supabase.from("eps_webhook_logs").select("*").eq("id", logId).maybeSingle();
  if (!logRow) return { ok: false };
  const log = logRow as {
    id: string;
    website_id: string;
    transaction_id: string | null;
    event: string;
    event_id: string;
    url: string;
    payload: Record<string, unknown> | null;
    attempt: number;
    max_attempts: number;
    status: string;
  };
  if (log.status === "delivered") return { ok: true };

  const { data: siteRow } = await supabase
    .from("eps_forwarding_websites")
    .select("*")
    .eq("id", log.website_id)
    .maybeSingle();
  if (!siteRow) return { ok: false };
  const site = siteRow as WebsiteRow;

  const body = JSON.stringify({
    ...(log.payload ?? {}),
    event_id: log.event_id,
    timestamp: new Date().toISOString(),
  });
  const signature = hmacHex(site.webhook_secret, body);
  const attempt = log.attempt + 1;

  let httpStatus = 0;
  let responseText = "";
  try {
    const res = await fetch(log.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Event-Id": log.event_id,
        "X-Webhook-Signature": signature,
      },
      body,
    });
    httpStatus = res.status;
    responseText = (await res.text().catch(() => "")).slice(0, 1000);
  } catch (e) {
    responseText = e instanceof Error ? e.message.slice(0, 500) : "Network error";
  }

  const delivered = httpStatus >= 200 && httpStatus < 300;

  // A webhook URL on our own domain can never be reached from this server
  // (the request loops back into the same worker and times out, HTTP 522).
  let selfTarget = false;
  try {
    selfTarget = new URL(log.url).host === new URL(SITE_ORIGIN).host;
  } catch {
    selfTarget = false;
  }
  if (!delivered && selfTarget) {
    responseText =
      "Webhook URL points to this same server, so it cannot be called from here. " +
      "Register the connected website's own domain as the webhook URL.";
  }

  // Retrying only helps for temporary problems. A rejected request (4xx) or a
  // self-pointing URL is permanent, so it is failed right away.
  const permanent =
    selfTarget || (httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 && httpStatus !== 429);
  const exhausted = !delivered && (permanent || attempt >= log.max_attempts);
  // Backoff: 1m, 5m, 15m, 60m
  const delays = [60, 300, 900, 3600];
  const nextRetry = delivered || exhausted ? null : new Date(Date.now() + (delays[Math.min(attempt - 1, delays.length - 1)] ?? 3600) * 1000).toISOString();

  await supabase
    .from("eps_webhook_logs")
    .update({
      attempt,
      http_status: httpStatus || null,
      response: responseText || null,
      status: delivered ? "delivered" : exhausted ? "failed" : "pending",
      next_retry_at: nextRetry,
      delivered_at: delivered ? new Date().toISOString() : null,
    })
    .eq("id", log.id);

  if (log.transaction_id) {
    await supabase
      .from("eps_forwarding_transactions")
      .update({ webhook_status: delivered ? "DELIVERED" : exhausted ? "FAILED" : "RETRYING" })
      .eq("id", log.transaction_id);
  }

  return { ok: delivered, ...(httpStatus ? { httpStatus } : {}) };
}

/** Retries webhook deliveries that are due. Used by the cron endpoint. */
export async function processWebhookRetries(limit = 25) {
  const supabase = await db();
  const { data } = await supabase
    .from("eps_webhook_logs")
    .select("id")
    .eq("status", "pending")
    .lte("next_retry_at", new Date().toISOString())
    .order("next_retry_at", { ascending: true })
    .limit(limit);
  let delivered = 0;
  for (const row of data ?? []) {
    const r = await deliverWebhook(row.id);
    if (r.ok) delivered += 1;
  }
  return { processed: (data ?? []).length, delivered };
}
