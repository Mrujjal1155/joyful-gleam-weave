/**
 * Public admin IP-recovery endpoints. An admin locked out by the IP allowlist
 * requests a one-time unlock link emailed to the configured recovery address;
 * opening that link adds the visitor's current IP to the allowlist.
 *
 * Both functions are deliberately unauthenticated (the locked-out admin may
 * not even be able to sign in) and never reveal whether the email matched.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  ALLOWED_IPS_KEY,
  RECOVERY_EMAIL_KEY,
  UNLOCK_TOKEN_KEY,
  clientIp,
  parseIpList,
  signUnlockToken,
  verifyUnlockToken,
} from "./admin-security.server";

export const requestAdminIpUnlock = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ email: z.string().email() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: row } = await supabaseAdmin
        .from("bot_settings")
        .select("value")
        .eq("key", RECOVERY_EMAIL_KEY)
        .maybeSingle();
      const recovery = (row?.value ?? "").trim().toLowerCase();
      if (recovery && recovery === data.email.trim().toLowerCase()) {
        const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
        const token = signUnlockToken(secret);
        await supabaseAdmin
          .from("bot_settings")
          .upsert({ key: UNLOCK_TOKEN_KEY, value: token });
        const { sendResendEmail, siteBaseUrl, getEmailBrand } = await import(
          "@/lib/email/resend.server"
        );
        const brand = await getEmailBrand();
        const link = `${siteBaseUrl()}/admin-unlock?token=${encodeURIComponent(token)}`;
        await sendResendEmail({
          to: recovery,
          subject: `${brand.siteName} — admin IP unlock link`,
          html: `
            <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:24px">
              <h2 style="margin:0 0 12px">Admin IP unlock</h2>
              <p style="color:#444;line-height:1.6">
                Someone requested admin access from a new IP address. If this was you,
                open the link below from the device you want to allow. It works once and
                expires in 15 minutes.
              </p>
              <p style="margin:20px 0">
                <a href="${link}" style="background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">
                  Allow my current IP
                </a>
              </p>
              <p style="color:#888;font-size:12px;word-break:break-all">${link}</p>
              <p style="color:#888;font-size:12px">If you did not request this, ignore this email — nothing will change.</p>
            </div>`,
          text: `Open this one-time link within 15 minutes to allow your current IP: ${link}`,
          kind: "test",
        });
      }
    } catch (e) {
      console.error("[admin-ip-recovery] request failed:", e);
    }
    // Always the same answer — never reveal whether the email matched.
    return { ok: true as const };
  });

export const unlockAdminIp = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ token: z.string().min(10) }).parse(input))
  .handler(async ({ data }) => {
    // Invalid/expired links are a normal outcome, not a crash — return a
    // result object so the page can show the message without an error overlay.
    const fail = (message: string) => ({ ok: false as const, ip: "", message });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("bot_settings")
      .select("value")
      .eq("key", UNLOCK_TOKEN_KEY)
      .maybeSingle();
    const stored = (row?.value ?? "").trim();
    if (!stored || stored !== data.token.trim()) {
      return fail("This link is invalid or has already been used.");
    }
    const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
    const res = verifyUnlockToken(secret, data.token.trim());
    if (!res.valid) {
      return fail(res.expired ? "This link has expired. Please request a new one." : "Invalid link.");
    }
    const ip = clientIp();
    if (!ip) return fail("Could not detect your IP address. Try again from a normal connection.");

    const { data: listRow } = await supabaseAdmin
      .from("bot_settings")
      .select("value")
      .eq("key", ALLOWED_IPS_KEY)
      .maybeSingle();
    const list = parseIpList(listRow?.value);
    if (!list.includes(ip)) list.push(ip);
    await supabaseAdmin
      .from("bot_settings")
      .upsert({ key: ALLOWED_IPS_KEY, value: list.join(",") });
    // Single-use: burn the token.
    await supabaseAdmin.from("bot_settings").upsert({ key: UNLOCK_TOKEN_KEY, value: "" });
    return { ok: true as const, ip, message: "" };
  });
