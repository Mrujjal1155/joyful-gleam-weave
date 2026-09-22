import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAX_BYTES = 4 * 1024 * 1024;

const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

function decodeBase64(b64: string): Uint8Array {
  const clean = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Screenshot upload for support tickets — any signed-in customer or admin. */
export const uploadSupportImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { filename: string; contentType: string; dataBase64: string }) => input)
  .handler(async ({ data, context }) => {
    const type = (data.contentType || "").toLowerCase();
    const ext = ALLOWED[type];
    if (!ext) throw new Error("Only PNG, JPG, WEBP, GIF or AVIF images are allowed.");

    const bytes = decodeBase64(data.dataBase64);
    if (!bytes.length) throw new Error("The file is empty.");
    if (bytes.length > MAX_BYTES) throw new Error("Image is too large (max 4 MB).");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `support/${context.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabaseAdmin.storage.from("site-assets").upload(path, bytes, {
      contentType: type,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw new Error(error.message);
    return { url: `/api/public/asset/${path}` };
  });

export type SupportOrderDetails = {
  order_no: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  discount: number;
  coupon_code: string | null;
  status: string;
  payment_method: string | null;
  txid: string | null;
  customer_name: string | null;
  customer_email: string | null;
  notes: string | null;
  delivered_content: string | null;
  paid_at: string | null;
  created_at: string;
};

/** Admin-only: full order details for the order attached to a ticket. */
export const getSupportOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ order_no: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }): Promise<SupportOrderDetails | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: role } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("Forbidden: admin access required.");

    const { data: o } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("order_no", data.order_no)
      .maybeSingle();
    if (!o) return null;

    return {
      order_no: String(o.order_no),
      product_name: String(o.product_name ?? ""),
      quantity: Number(o.quantity ?? 1),
      unit_price: Number(o.unit_price ?? 0),
      total: Number(o.total ?? 0),
      discount: Number(o.discount ?? 0),
      coupon_code: o.coupon_code ?? null,
      status: String(o.status ?? "pending"),
      payment_method: o.payment_method ?? null,
      txid: o.txid ?? null,
      customer_name: o.customer_name ?? null,
      customer_email: o.customer_email ?? null,
      notes: o.notes ?? null,
      delivered_content: o.delivered_content == null ? null : JSON.stringify(o.delivered_content, null, 2),
      paid_at: o.paid_at ?? null,
      created_at: String(o.created_at),
    };
  });

/**
 * Private support attachments: ticket images live in a private folder and are
 * never served through the public asset route. This returns a short-lived
 * signed URL, but only to the person who uploaded it or to an admin.
 */
export const signSupportImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ url: z.string().min(1).max(500) }).parse(input))
  .handler(async ({ data, context }): Promise<{ url: string | null }> => {
    const raw = data.url.trim();
    const path = raw.replace(/^https?:\/\/[^/]+/, "").replace(/^\/api\/public\/asset\//, "");
    if (!path.startsWith("support/") || path.includes("..")) return { url: null };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const owner = path.split("/")[1] ?? "";
    if (owner !== context.userId) {
      const { data: role } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId)
        .eq("role", "admin")
        .maybeSingle();
      if (!role) return { url: null };
    }

    const { data: signed } = await supabaseAdmin.storage
      .from("site-assets")
      .createSignedUrl(path, 3600);
    return { url: signed?.signedUrl ?? null };
  });
