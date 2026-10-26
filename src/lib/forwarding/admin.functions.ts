/**
 * Admin server functions for the isolated "EPS Payment Forwarding" module.
 * Every function is admin-only and never returns EPS credentials or full
 * website secrets.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(userId: string, claims?: Record<string, unknown>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: admin access required.");

  // Same IP allowlist + 2FA enforcement as the main admin functions.
  const { ALLOWED_IPS_KEY, clientIp, parseIpList } = await import("@/lib/admin-security.server");
  const { data: ipRow } = await supabaseAdmin
    .from("bot_settings")
    .select("value")
    .eq("key", ALLOWED_IPS_KEY)
    .maybeSingle();
  const allowedIps = parseIpList(ipRow?.value);
  if (allowedIps.length > 0) {
    const ip = clientIp();
    if (!ip || !allowedIps.includes(ip)) {
      throw new Error("Access blocked: this IP address is not on the admin allowlist.");
    }
  }
  const aal = (claims as { aal?: string } | undefined)?.aal;
  if (aal !== "aal2") {
    const { data: factors } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId });
    const hasVerifiedTotp = (factors?.factors ?? []).some(
      (f) => f.factor_type === "totp" && f.status === "verified",
    );
    if (hasVerifiedTotp) {
      throw new Error("Two-factor verification required. Sign in again with your authenticator code.");
    }
  }
  return supabaseAdmin;
}

export type FwdWebsite = {
  id: string;
  name: string;
  domain: string;
  website_code: string;
  api_key: string;
  api_secret_masked: string;
  webhook_url: string;
  webhook_secret_masked: string;
  status: string;
  created_at: string;
  tx_count: number;
  success_amount: number;
  failed_count: number;
};

export type FwdTransaction = {
  id: string;
  website_name: string;
  website_code: string;
  order_id: string;
  central_payment_id: string;
  merchant_transaction_id: string;
  eps_transaction_id: string | null;
  amount: number;
  verified_amount: number | null;
  status: string;
  ipn_status: string;
  verification_status: string;
  webhook_status: string;
  customer_email: string | null;
  error: string | null;
  paid_at: string | null;
  created_at: string;
};

const CODE_RE = /^[A-Z0-9_]{3,32}$/;

/* ─── overview ────────────────────────────────────────────── */

export const fwdOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data: sites } = await db.from("eps_forwarding_websites").select("id,status");
    const rows: Array<{ id: string; website_code: string; order_id: string; amount: number; status: string; eps_transaction_id: string | null; created_at: string }> = [];
    for (let from = 0; ; from += 1000) {
      const { data: page } = await db
        .from("eps_forwarding_transactions")
        .select("id,website_code,order_id,amount,status,eps_transaction_id,created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, from + 999);
      rows.push(...(page ?? []));
      if ((page ?? []).length < 1000) break;
    }
    const sum = (f: (s: string) => boolean) =>
      rows.filter((r) => f(r.status)).reduce((a, r) => a + Number(r.amount ?? 0), 0);

    return {
      totalWebsites: (sites ?? []).length,
      activeWebsites: (sites ?? []).filter((s) => s.status === "active").length,
      totalTransactions: rows.length,
      success: rows.filter((r) => r.status === "SUCCESS").length,
      pending: rows.filter((r) =>
        ["PENDING", "INITIALIZED", "PROCESSING", "CUSTOMER_REDIRECTED", "IPN_RECEIVED", "VERIFYING"].includes(
          r.status,
        ),
      ).length,
      failed: rows.filter((r) => ["FAILED", "CANCELLED", "EXPIRED", "VERIFICATION_FAILED"].includes(r.status))
        .length,
      totalAmount: sum((s) => s === "SUCCESS"),
      recent: rows.slice(0, 12).map((r) => ({
        id: r.id,
        website_code: r.website_code,
        order_id: r.order_id,
        amount: Number(r.amount ?? 0),
        eps_transaction_id: r.eps_transaction_id,
        status: r.status,
        created_at: r.created_at,
      })),
    };
  });

/* ─── websites ────────────────────────────────────────────── */

export const fwdListWebsites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { maskSecret } = await import("@/lib/forwarding/core.server");
    const { data } = await db
      .from("eps_forwarding_websites")
      .select("*")
      .order("created_at", { ascending: false });
    const { data: txs } = await db
      .from("eps_forwarding_transactions")
      .select("website_id,status,amount");

    const websites: FwdWebsite[] = (data ?? []).map((w) => {
      const mine = (txs ?? []).filter((t) => t.website_id === w.id);
      return {
        id: w.id,
        name: w.name,
        domain: w.domain,
        website_code: w.website_code,
        api_key: w.api_key,
        api_secret_masked: maskSecret(w.api_secret),
        webhook_url: w.webhook_url,
        webhook_secret_masked: maskSecret(w.webhook_secret),
        status: w.status,
        created_at: w.created_at,
        tx_count: mine.length,
        success_amount: mine
          .filter((t) => t.status === "SUCCESS")
          .reduce((a, t) => a + Number(t.amount ?? 0), 0),
        failed_count: mine.filter((t) =>
          ["FAILED", "CANCELLED", "EXPIRED", "VERIFICATION_FAILED"].includes(t.status),
        ).length,
      };
    });
    return { websites };
  });

export const fwdSaveWebsite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id?: string;
      name: string;
      domain: string;
      website_code: string;
      webhook_url: string;
      status?: string;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { newToken } = await import("@/lib/forwarding/core.server");

    const name = data.name.trim();
    const domain = data.domain.trim().replace(/\/+$/, "");
    const code = data.website_code.trim().toUpperCase();
    const webhook = data.webhook_url.trim();

    if (name.length < 2) throw new Error("Website name is required.");
    if (!/^https?:\/\/[^\s]+$/.test(domain)) throw new Error("Domain must be a full https:// URL.");
    if (!CODE_RE.test(code)) throw new Error("Website code must be 3–32 characters: A–Z, 0–9 or _.");
    if (!/^https:\/\/[^\s]+$/.test(webhook)) throw new Error("Webhook URL must be an https:// URL.");

    if (data.id) {
      const { error } = await db
        .from("eps_forwarding_websites")
        .update({ name, domain, website_code: code, webhook_url: webhook, status: data.status ?? "active" })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true as const, created: false as const };
    }

    const apiKey = newToken("epsfwd", 18);
    const apiSecret = newToken("sec", 32);
    const webhookSecret = newToken("whsec", 32);
    const { data: row, error } = await db
      .from("eps_forwarding_websites")
      .insert({
        name,
        domain,
        website_code: code,
        webhook_url: webhook,
        status: data.status ?? "active",
        api_key: apiKey,
        api_secret: apiSecret,
        webhook_secret: webhookSecret,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    // Secrets are shown exactly once, right after creation.
    return {
      ok: true as const,
      created: true as const,
      id: row.id,
      api_key: apiKey,
      api_secret: apiSecret,
      webhook_secret: webhookSecret,
    };
  });

export const fwdToggleWebsite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; active: boolean }) => input)
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { error } = await db
      .from("eps_forwarding_websites")
      .update({ status: data.active ? "active" : "disabled" })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const fwdRegenerateSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; kind: "api" | "webhook" }) => input)
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { newToken } = await import("@/lib/forwarding/core.server");
    const secret = newToken(data.kind === "api" ? "sec" : "whsec", 32);
    const patch = data.kind === "api" ? { api_secret: secret } : { webhook_secret: secret };
    const { error } = await db.from("eps_forwarding_websites").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const, secret };
  });

/* ─── transactions / logs ─────────────────────────────────── */

export const fwdListTransactions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { websiteId?: string; status?: string; search?: string; limit?: number }) => input ?? {})
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    let q = db
      .from("eps_forwarding_transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 100, 300));
    if (data.websiteId) q = q.eq("website_id", data.websiteId);
    if (data.status) q = q.eq("status", data.status);

    // Search by central payment id, order id, website code, EPS / merchant tx id.
    const term = (data.search ?? "").trim().replace(/[%,()]/g, "");
    if (term) {
      const like = `%${term}%`;
      q = q.or(
        [
          `central_payment_id.ilike.${like}`,
          `merchant_transaction_id.ilike.${like}`,
          `eps_transaction_id.ilike.${like}`,
          `order_id.ilike.${like}`,
          `website_code.ilike.${like}`,
        ].join(","),
      );
    }

    const { data: rows } = await q;
    const { data: sites } = await db.from("eps_forwarding_websites").select("id,name");
    const nameFor = (id: string) => (sites ?? []).find((s) => s.id === id)?.name ?? "—";

    const transactions: FwdTransaction[] = (rows ?? []).map((r) => ({
      id: r.id,
      website_name: nameFor(r.website_id),
      website_code: r.website_code,
      order_id: r.order_id,
      central_payment_id: r.central_payment_id ?? r.merchant_transaction_id,
      merchant_transaction_id: r.merchant_transaction_id,
      eps_transaction_id: r.eps_transaction_id,
      amount: Number(r.amount ?? 0),
      verified_amount: r.verified_amount === null ? null : Number(r.verified_amount),
      status: r.status,
      ipn_status: r.ipn_status ?? "NONE",
      verification_status: r.verification_status ?? "NONE",
      webhook_status: r.webhook_status ?? "NONE",
      customer_email: r.customer_email,
      error: r.error,
      paid_at: r.paid_at,
      created_at: r.created_at,
    }));
    return { transactions };
  });

export const fwdListIpnLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data } = await db
      .from("eps_ipn_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    const { data: sites } = await db.from("eps_forwarding_websites").select("id,website_code");
    const nameFor = (id: string | null) =>
      (sites ?? []).find((s) => s.id === id)?.website_code ?? null;
    return {
      logs: (data ?? []).map((l) => ({
        id: l.id,
        created_at: l.created_at,
        merchant_transaction_id: l.merchant_transaction_id,
        eps_transaction_id: l.eps_transaction_id,
        amount: l.amount === null ? null : Number(l.amount),
        gateway_status: l.gateway_status,
        processing_status: l.processing_status,
        website_code: nameFor(l.website_id),
        error: l.error,
        decrypted: l.decrypted ? JSON.stringify(l.decrypted, null, 2) : null,
      })),
    };
  });

export const fwdListWebhookLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data } = await db
      .from("eps_webhook_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    const { data: sites } = await db.from("eps_forwarding_websites").select("id,website_code");
    return {
      logs: (data ?? []).map((l) => ({
        id: l.id,
        website_code: (sites ?? []).find((s) => s.id === l.website_id)?.website_code ?? "—",
        order_id: l.order_id,
        event: l.event,
        event_id: l.event_id,
        url: l.url,
        attempt: l.attempt,
        max_attempts: l.max_attempts,
        http_status: l.http_status,
        response: l.response,
        status: l.status,
        next_retry_at: l.next_retry_at,
        created_at: l.created_at,
      })),
    };
  });

export const fwdRetryWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId, context.claims);
    const { deliverWebhook } = await import("@/lib/forwarding/core.server");
    const result = await deliverWebhook(data.id);
    return { ok: result.ok, httpStatus: result.httpStatus ?? null };
  });

/* ─── settings ────────────────────────────────────────────── */

const SETTING_KEYS = [
  "fwd_enabled",
  "fwd_require_signature",
  "fwd_rate_limit_per_min",
  "fwd_webhook_max_attempts",
  "fwd_ipn_tolerance_minutes",
  "fwd_amount_tolerance",
];

export const fwdGetSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data } = await db.from("bot_settings").select("key,value").in("key", SETTING_KEYS);
    const out: Record<string, string> = {};
    for (const r of data ?? []) out[r.key] = r.value ?? "";
    return out;
  });

export const fwdSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: Record<string, string>) => input)
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const rows = Object.entries(data)
      .filter(([k]) => SETTING_KEYS.includes(k))
      .map(([key, value]) => ({ key, value: String(value ?? "") }));
    if (rows.length) {
      const { error } = await db.from("bot_settings").upsert(rows, { onConflict: "key" });
      if (error) throw new Error(error.message);
    }
    return { ok: true as const };
  });
