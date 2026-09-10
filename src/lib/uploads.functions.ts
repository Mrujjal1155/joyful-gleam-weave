import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Largest file the bucket accepts (matches the storage bucket limit). */
const MAX_BYTES = 4 * 1024 * 1024;

const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

function decodeBase64(b64: string): Uint8Array {
  const clean = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Admin-only image upload (logo, favicon, share image, payment badges…).
 * Files live in the private `site-assets` bucket and are served publicly
 * through /api/public/asset/<path> with long-lived CDN caching.
 */
export const uploadSiteAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { filename: string; contentType: string; dataBase64: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: role } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("Forbidden: admin access required.");

    const type = (data.contentType || "").toLowerCase();
    const ext = ALLOWED[type];
    if (!ext) throw new Error("Only PNG, JPG, WEBP, GIF, AVIF, SVG or ICO images are allowed.");

    const bytes = decodeBase64(data.dataBase64);
    if (!bytes.length) throw new Error("The file is empty.");
    if (bytes.length > MAX_BYTES) throw new Error("File is too large (max 4 MB).");

    const base = (data.filename || "image")
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "image";
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}.${ext}`;

    const { error } = await supabaseAdmin.storage.from("site-assets").upload(path, bytes, {
      contentType: type,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw new Error(error.message);

    return { url: `/api/public/asset/${path}` };
  });
