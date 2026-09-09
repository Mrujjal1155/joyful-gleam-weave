import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { listProducts, type QorixProduct } from "@/lib/qorix.functions";

/* ─── helpers ─────────────────────────────────────────────── */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertAdmin(userId: string) {
  const db = await admin();
  const { data } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: admin access required.");
  return db;
}

/* ─── access ──────────────────────────────────────────────── */

/** True when the signed-in user is an admin; also reports whether any admin exists yet. */
export const getAdminAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { data: mine } = await db
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    const { count } = await db
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    return { isAdmin: !!mine, adminsExist: (count ?? 0) > 0 };
  });

/** First signed-in user can claim admin while no admin exists. */
export const claimFirstAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { count } = await db
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    if ((count ?? 0) > 0) throw new Error("An admin already exists.");
    const { error } = await db.from("user_roles").insert({ user_id: context.userId, role: "admin" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ─── settings (site / email / payment) ───────────────────── */

export const getBotSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId);
    const { data } = await db.from("bot_settings").select("key, value");
    const out: Record<string, string> = {};
    for (const row of data ?? []) out[row.key] = row.value ?? "";
    return out;
  });

export const saveBotSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ values: z.record(z.string(), z.string()) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    const rows = Object.entries(data.values).map(([key, value]) => ({ key, value }));
    if (!rows.length) return { ok: true as const };
    const { error } = await db.from("bot_settings").upsert(rows, { onConflict: "key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ─── currency rates ──────────────────────────────────────── */

export const getAdminRates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId);
    const { data } = await db.from("currency_rates").select("*").order("code");
    return (data ?? []) as Array<{
      code: string;
      rate: number;
      is_active: boolean;
      locale_tag: string | null;
    }>;
  });

export const saveRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        code: z.string().min(3).max(5),
        rate: z.number().positive(),
        is_active: z.boolean(),
        locale_tag: z.string().max(20).optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    const { error } = await db
      .from("currency_rates")
      .upsert(
        {
          code: data.code.toUpperCase(),
          rate: data.rate,
          is_active: data.is_active,
          locale_tag: data.locale_tag ?? null,
        },
        { onConflict: "code" },
      );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const deleteRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ code: z.string().min(3) }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    await db.from("currency_rates").delete().eq("code", data.code.toUpperCase());
    return { ok: true as const };
  });

/* ─── products (reseller API + local overrides) ───────────── */

export type AdminProduct = {
  id: string;
  api_name: string;
  api_price: number;
  api_image: string | null;
  api_description: string | null;
  category_name: string | null;
  stock: number;
  delivery_type: string;
  name: string | null;
  description: string | null;
  image_url: string | null;
  price_usd: number | null;
  badge: string | null;
  hidden: boolean;
  featured: boolean;
  sort_order: number | null;
  selling_price: number;
};

export const listAdminProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId);

    const [{ data: overrides }, { data: settings }, out] = await Promise.all([
      db.from("product_overrides").select("*"),
      db.from("bot_settings").select("key, value").eq("key", "pricing_margin_percent").maybeSingle(),
      listProducts({ data: {} }),
    ]);

    const margin = Number(settings?.value ?? 50);
    const byId = new Map((overrides ?? []).map((o) => [o.product_id, o]));

    const products: AdminProduct[] = ((out.products ?? []) as QorixProduct[]).map((p) => {
      const o = byId.get(p.id);
      const base = Number(p.price ?? 0);
      const auto = p.instant === true || p.delivery_type === "auto" || p.delivery_type === "instant";
      const selling =
        o?.price_usd != null
          ? Number(o.price_usd)
          : Math.round(base * (1 + margin / 100) * 100) / 100;
      return {
        id: p.id,
        api_name: p.name,
        api_price: base,
        api_image: p.image_url ?? null,
        api_description: p.description ?? null,
        category_name: p.category_name ?? null,
        stock: p.stock ?? 0,
        delivery_type: auto ? "auto" : "manual",
        name: o?.name ?? null,
        description: o?.description ?? null,
        image_url: o?.image_url ?? null,
        price_usd: o?.price_usd != null ? Number(o.price_usd) : null,
        badge: o?.badge ?? null,
        hidden: o?.hidden ?? false,
        featured: o?.featured ?? false,
        sort_order: o?.sort_order ?? null,
        selling_price: selling,
      };
    });

    return {
      ok: out.ok,
      error: out.error,
      margin,
      products,
      categories: out.categories ?? [],
    };
  });

export const saveProductOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        product_id: z.string().min(1),
        name: z.string().max(200).nullable().optional(),
        description: z.string().max(4000).nullable().optional(),
        image_url: z.string().max(1000).nullable().optional(),
        price_usd: z.number().nonnegative().nullable().optional(),
        badge: z.string().max(60).nullable().optional(),
        hidden: z.boolean().optional(),
        featured: z.boolean().optional(),
        sort_order: z.number().int().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    const clean = (v: string | null | undefined) => (v == null || v === "" ? null : v);
    const { error } = await db.from("product_overrides").upsert(
      {
        product_id: data.product_id,
        name: clean(data.name),
        description: clean(data.description),
        image_url: clean(data.image_url),
        price_usd: data.price_usd ?? null,
        badge: clean(data.badge),
        hidden: data.hidden ?? false,
        featured: data.featured ?? false,
        sort_order: data.sort_order ?? null,
      },
      { onConflict: "product_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Save the display order (serial numbers) of the products shown on the site. */
export const saveProductOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        items: z
          .array(z.object({ product_id: z.string().min(1), sort_order: z.number().int().nullable() }))
          .max(500),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    if (!data.items.length) return { ok: true as const };

    const ids = data.items.map((i) => i.product_id);
    const { data: existing } = await db.from("product_overrides").select("*").in("product_id", ids);
    const byId = new Map((existing ?? []).map((r) => [r.product_id, r]));

    const rows = data.items.map((i) => {
      const prev = byId.get(i.product_id);
      return {
        product_id: i.product_id,
        name: prev?.name ?? null,
        description: prev?.description ?? null,
        image_url: prev?.image_url ?? null,
        price_usd: prev?.price_usd ?? null,
        badge: prev?.badge ?? null,
        hidden: prev?.hidden ?? false,
        featured: prev?.featured ?? false,
        sort_order: i.sort_order,
      };
    });

    const { error } = await db.from("product_overrides").upsert(rows, { onConflict: "product_id" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const resetProductOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ product_id: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    await db.from("product_overrides").delete().eq("product_id", data.product_id);
    return { ok: true as const };
  });

/* ─── orders ──────────────────────────────────────────────── */

export type AdminOrder = {
  id: string;
  order_no: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  status: string;
  customer_name: string | null;
  customer_email: string | null;
  payment_method: string | null;
  txid: string | null;
  qorix_order_id: string | null;
  delivered_content: string | null;
  notes: string | null;
  paid_at: string | null;
  created_at: string;
};

export const listAdminOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOrder[]> => {
    const db = await assertAdmin(context.userId);
    const { data } = await db
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    return (data ?? []).map((r) => ({
      id: r.id,
      order_no: r.order_no,
      product_id: r.product_id,
      product_name: r.product_name,
      quantity: r.quantity,
      unit_price: Number(r.unit_price),
      total: Number(r.total),
      status: r.status,
      customer_name: r.customer_name,
      customer_email: r.customer_email,
      payment_method: r.payment_method,
      txid: r.txid,
      qorix_order_id: r.qorix_order_id,
      delivered_content: r.delivered_content == null ? null : JSON.stringify(r.delivered_content, null, 2),
      notes: r.notes,
      paid_at: r.paid_at,
      created_at: r.created_at,
    }));
  });

export const updateOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        order_no: z.string().min(1),
        status: z.enum(["pending", "paid", "completed", "cancelled", "refunded"]).optional(),
        notes: z.string().max(2000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    const patch: { status?: string; notes?: string } = {};
    if (data.status) patch.status = data.status;
    if (data.notes !== undefined) patch.notes = data.notes;
    const { error } = await db.from("orders").update(patch).eq("order_no", data.order_no);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ─── dashboard ───────────────────────────────────────────── */

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId);
    const since = new Date();
    since.setHours(0, 0, 0, 0);

    const [orders, apiOut, hiddenCount] = await Promise.all([
      db.from("orders").select("total, status, created_at").limit(1000),
      listProducts({ data: {} }),
      db.from("product_overrides").select("product_id", { count: "exact", head: true }).eq("hidden", true),
    ]);

    const rows = orders.data ?? [];
    const revenue = rows
      .filter((r) => r.status === "completed" || r.status === "paid")
      .reduce((sum, r) => sum + Number(r.total ?? 0), 0);

    return {
      revenue,
      totalOrders: rows.length,
      ordersToday: rows.filter((r) => new Date(String(r.created_at)) >= since).length,
      pending: rows.filter((r) => r.status === "pending").length,
      completed: rows.filter((r) => r.status === "completed").length,
      products: (apiOut.products ?? []).length,
      hidden: hiddenCount.count ?? 0,
      catalogueOk: apiOut.ok,
      catalogueError: apiOut.error,
    };
  });
