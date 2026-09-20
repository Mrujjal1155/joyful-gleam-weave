/**
 * Resend transactional email helper (server-only).
 *
 * Reads RESEND_API_KEY inside each call (never at module scope) and fails
 * soft: a missing key or provider error never throws, so order flows are never
 * blocked by email delivery.
 */
import { EMAIL_LOGO_BASE64, EMAIL_LOGO_CID, EMAIL_LOGO_FILENAME } from "./logo-data";
import { PRODUCTION_SITE_URL } from "@/lib/site-url";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/** Inline logo reference used by the email header (attached as a cid image). */
export const EMAIL_LOGO_SRC = `cid:${EMAIL_LOGO_CID}`;

export type EmailKind =
  | "order_receipt"
  | "order_delivered"
  | "order_cancelled"
  | "admin_notify"
  | "test";

const TOGGLE_KEY: Record<EmailKind, string> = {
  order_receipt: "email_receipt_enabled",
  order_delivered: "email_delivered_enabled",
  order_cancelled: "email_cancelled_enabled",
  admin_notify: "email_admin_notify_enabled",
  test: "",
};

export interface EmailAttachment {
  filename: string;
  /** base64 encoded file content */
  content: string;
  contentType?: string | undefined;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string | undefined;
  replyTo?: string | undefined;
  tags?: { name: string; value: string }[] | undefined;
  /** When set, the send is skipped if that email type is disabled in settings. */
  kind?: EmailKind | undefined;
  attachments?: EmailAttachment[] | undefined;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string | undefined;
  error?: string | undefined;
  skipped?: boolean | undefined;
}

export interface EmailConfig {
  fromName: string;
  fromAddress: string;
  from: string;
  replyTo: string;
  notifyEmail: string;
  apiKeyConfigured: boolean;
  apiKeySource: "admin" | "env" | "none";
  apiKey: string;
  masterEnabled: boolean;
  logoUrl: string;
  siteName: string;
  toggles: Record<string, boolean>;
}

const CONFIG_KEYS = [
  "resend_api_key",
  "email_enabled",
  "email_cancelled_enabled",
  "email_from_name",
  "email_from_address",
  "email_reply_to",
  "email_admin_notify",
  "email_receipt_enabled",
  "email_delivered_enabled",
  "email_admin_notify_enabled",
  "site_brand_name",
  "site_brand_logo",
];

/** Absolute base URL of the deployed site (used for links and the logo). */
export function siteBaseUrl(): string {
  const raw = process.env["PRODUCTION_SITE_URL"] ?? PRODUCTION_SITE_URL;
  return raw.replace(/\/+$/, "");
}

/** Make the admin logo usable in an email client; falls back to the inline logo. */
export function resolveLogoUrl(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (!v) return EMAIL_LOGO_SRC;
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("//")) return `https:${v}`;
  if (v.startsWith("/")) return `${siteBaseUrl()}${v}`;
  return EMAIL_LOGO_SRC;
}

function isOn(value: string | undefined, fallback = true): boolean {
  const v = (value ?? "").trim().toLowerCase();
  if (!v) return fallback;
  return v === "on" || v === "true" || v === "1" || v === "yes";
}

async function loadSettings(): Promise<Record<string, string>> {
  const cfg: Record<string, string> = {};
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("bot_settings").select("key,value").in("key", CONFIG_KEYS);
    for (const r of data ?? []) cfg[r.key as string] = ((r as { value: string | null }).value ?? "").toString();
  } catch (e) {
    console.error("[email] settings load failed:", e);
  }
  return cfg;
}

/** Brand header data shared by every email template. Never throws. */
export async function getEmailBrand(): Promise<{ siteName: string; logoUrl: string }> {
  const cfg = await loadSettings();
  return {
    siteName: (cfg["site_brand_name"] || "lovableCredit.com").trim(),
    logoUrl: resolveLogoUrl(cfg["site_brand_logo"]),
  };
}

function envFromAddress(): string {
  const explicit = process.env["RESEND_FROM"];
  if (explicit && explicit.includes("@")) return explicit;
  const domain = siteBaseUrl().replace(/^https?:\/\//, "");
  return `noreply@${domain}`;
}

/** Effective email configuration: admin settings win over env fallbacks. */
export async function getEmailConfig(): Promise<EmailConfig> {
  const cfg = await loadSettings();
  const fallbackAddress = envFromAddress();
  const siteName = (cfg["site_brand_name"] || "lovableCredit.com").trim();
  const fromName = (cfg["email_from_name"] || siteName).trim();
  const adminKey = (cfg["resend_api_key"] || "").trim();
  const envKey = (process.env["RESEND_API_KEY"] || "").trim();
  const apiKey = adminKey || envKey;
  const fromAddress = (cfg["email_from_address"] || fallbackAddress).trim();

  return {
    fromName,
    fromAddress,
    from: fromName ? `${fromName} <${fromAddress}>` : fromAddress,
    replyTo: (cfg["email_reply_to"] || "").trim(),
    notifyEmail: (cfg["email_admin_notify"] || "").trim(),
    apiKeyConfigured: Boolean(apiKey),
    apiKeySource: adminKey ? "admin" : envKey ? "env" : "none",
    apiKey,
    masterEnabled: isOn(cfg["email_enabled"]),
    logoUrl: resolveLogoUrl(cfg["site_brand_logo"]),
    siteName,
    toggles: {
      email_receipt_enabled: isOn(cfg["email_receipt_enabled"]),
      email_delivered_enabled: isOn(cfg["email_delivered_enabled"]),
      email_admin_notify_enabled: isOn(cfg["email_admin_notify_enabled"]),
      email_cancelled_enabled: isOn(cfg["email_cancelled_enabled"]),
    },
  };
}

/** Inline logo + any extra files (e.g. the invoice PDF). */
function buildAttachments(input: SendEmailInput) {
  const out: Array<Record<string, string>> = [];
  if (input.html.includes(EMAIL_LOGO_SRC)) {
    out.push({
      filename: EMAIL_LOGO_FILENAME,
      content: EMAIL_LOGO_BASE64,
      content_type: "image/png",
      content_id: EMAIL_LOGO_CID,
      disposition: "inline",
    });
  }
  for (const a of input.attachments ?? []) {
    out.push({
      filename: a.filename,
      content: a.content,
      content_type: a.contentType ?? "application/octet-stream",
      disposition: "attachment",
    });
  }
  return out.length ? out : undefined;
}

/** Send one transactional email through Resend. Never throws. */
export async function sendResendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const config = await getEmailConfig();
  const apiKey = config.apiKey;
  if (!apiKey) {
    console.warn("[email] Resend API key not configured — skipping send to", input.to);
    return { ok: false, error: "Resend API key is not configured (Admin → Settings → Email)" };
  }

  if (input.kind !== "test" && !config.masterEnabled) {
    return { ok: false, skipped: true, error: "Order emails are switched off in settings" };
  }
  const toggleKey = input.kind ? TOGGLE_KEY[input.kind] : "";
  if (toggleKey && config.toggles[toggleKey] === false) {
    return { ok: false, skipped: true, error: "Disabled in email settings" };
  }

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from: config.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        reply_to: (input.replyTo || config.replyTo || "").trim() || undefined,
        tags: input.tags,
        attachments: buildAttachments(input),
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error(`[email] Resend error [${res.status}] for ${input.to}: ${body.slice(0, 300)}`);
      return { ok: false, error: `Resend ${res.status}: ${body.slice(0, 200)}` };
    }

    const data = (await res.json()) as { id?: string };
    return { ok: true, id: data.id };
  } catch (e) {
    console.error("[email] send failed:", e);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
