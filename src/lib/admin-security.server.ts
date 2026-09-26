/**
 * Admin security helpers (server-only): client IP detection, the admin IP
 * allowlist, and the one-time email recovery token used when an admin is
 * locked out because their IP changed.
 */
import { createHmac, timingSafeEqual, randomBytes } from "crypto";
import { getRequestHeader } from "@tanstack/react-start/server";

export const ALLOWED_IPS_KEY = "admin_allowed_ips";
export const RECOVERY_EMAIL_KEY = "admin_ip_recovery_email";
/** Name intentionally contains "token" so the public settings policy hides it. */
export const UNLOCK_TOKEN_KEY = "admin_ip_unlock_token";

/** Best-effort client IP from proxy headers (Cloudflare sets cf-connecting-ip). */
export function clientIp(): string {
  const cf = getRequestHeader("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = getRequestHeader("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return "";
}

export function parseIpList(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const UNLOCK_TTL_MS = 15 * 60 * 1000;

/** Token shape: <expiryMs>.<nonce>.<hmac-sha256 hex> */
export function signUnlockToken(secret: string): string {
  const payload = `${Date.now() + UNLOCK_TTL_MS}.${randomBytes(8).toString("hex")}`;
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyUnlockToken(
  secret: string,
  token: string,
): { valid: boolean; expired: boolean } {
  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false, expired: false };
  const [expiry, nonce, sig] = parts as [string, string, string];
  const payload = `${expiry}.${nonce}`;
  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { valid: false, expired: false };
  if (Number(expiry) < Date.now()) return { valid: false, expired: true };
  return { valid: true, expired: false };
}
