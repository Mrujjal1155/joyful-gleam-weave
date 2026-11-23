import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { listQorixProducts, getQorixBalance, type QorixProduct } from "@/lib/qorix.server";
import { SITE_DEFAULTS } from "@/lib/site-content";
import { phoneFromNotes } from "@/lib/phone";
import { orderAccounting, sumAccounting, accountingDate, bangladeshDayStart } from "@/lib/order-profit";

/* ─── helpers ─────────────────────────────────────────────── */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertAdmin(userId: string, claims?: Record<string, unknown>) {
  const db = await admin();
  const { data } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: admin access required.");

  // 2FA: an admin with a verified authenticator factor must present an aal2
  // session; a plain password session (aal1) is rejected.
  const aal = (claims as { aal?: string } | undefined)?.aal;
  if (aal !== "aal2") {
    const { data: factors } = await db.auth.admin.mfa.listFactors({ userId });
    const hasVerifiedTotp = (factors?.factors ?? []).some(
      (f) => f.factor_type === "totp" && f.status === "verified",
    );
    if (hasVerifiedTotp) {
      throw new Error("Two-factor verification required. Sign in again with your authenticator code.");
    }
  }
  return db;
}

/* ─── access ──────────────────────────────────────────────── */

/**
 * True when the signed-in user is an admin; also reports whether any admin
 * exists yet. Safe to call without a session — returns isAdmin: false instead
 * of throwing, so the admin gate can render its login form.
 */
export const getAdminAccess = createServerFn({ method: "GET" }).handler(async () => {
  const { optionalUserId } = await import("@/lib/optional-auth.server");
  const userId = await optionalUserId();
  const db = await admin();
  const { count } = await db
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  const adminsExist = (count ?? 0) > 0;
  if (!userId) return { isAdmin: false, adminsExist, signedIn: false };
  const { data: mine } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return { isAdmin: !!mine, adminsExist, signedIn: true };
});

/* ─── settings (site / email / payment) ───────────────────── */

const ADMIN_EDITABLE_SETTING_KEYS = new Set([
  ...Object.keys(SITE_DEFAULTS),
  "pricing_margin_percent",
  "vip_offer_map",
  "pricing_round_to",
  "site_default_currency",
  "binance_enable_payid",
  "binance_enable_crypto",
  "binance_pay",
  "usdt_bep20",
  "usdt_trc20",
  "pay_instructions",
  "eps_enabled",
  "paykori_enabled",
  "paykori_api_key",
  "paykori_base",
  "zinipay_enabled",
  "oxapay_enabled",
  "quickcash_enabled",
  "quickcash_checkout_banner",
  "eps_username",
  "eps_password",
  "eps_hash_key",
  "eps_merchant_id",
  "eps_store_id",
  "eps_secret_key",
  "eps_base",
  "eps_transaction_type_id",
  "bdt_rate",
  "admin_allowed_ips",
  "admin_ip_recovery_email",
  "resend_api_key",
  "email_enabled",
  "email_receipt_enabled",
  "email_delivered_enabled",
  "email_admin_notify_enabled",
  "email_cancelled_enabled",
  "email_from_name",
  "email_from_address",
  "email_reply_to",
  "email_admin_notify",
  "popup_enabled",
  "popup_title",
  "popup_message",
  "popup_coupon",
  "popup_coupon_note",
  "popup_image",
  "site_popup_icon_upload",
  "popup_groups",
  "popup_groups_title",
  "popup_frequency",
]);

export const getBotSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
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
    const db = await assertAdmin(context.userId, context.claims);
    const entries = Object.entries(data.values);
    const rejected = entries.find(
      ([key]) =>
        !ADMIN_EDITABLE_SETTING_KEYS.has(key) &&
        !/^(category_icon|category_products|bulk_discount):[A-Za-z0-9_-]{1,200}$/.test(key),
    );
    if (rejected) throw new Error(`This setting cannot be changed from the admin panel: ${rejected[0]}`);
    const rows = entries.map(([key, value]) => ({ key, value }));
    if (!rows.length) return { ok: true as const };
    const { error } = await db.from("bot_settings").upsert(rows, { onConflict: "key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ─── currency rates ──────────────────────────────────────── */

export const getAdminRates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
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
    const db = await assertAdmin(context.userId, context.claims);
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
    const db = await assertAdmin(context.userId, context.claims);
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
  /** Which checkout flow this product uses: "default" or "wizard". */
  order_theme: string;
  /** Optional YouTube setup-guide link shown after delivery. Empty = hidden. */
  guide_video_url: string | null;
  pending_review: boolean;
};

/** Builds the admin catalogue view; `fresh` bypasses any upstream/edge caching. */
async function buildAdminCatalogue(userId: string, fresh: boolean) {
  const db = await assertAdmin(userId);

  const [{ data: overrides }, { data: settings }, out] = await Promise.all([
    db.from("product_overrides").select("*"),
    db.from("bot_settings").select("key, value").eq("key", "pricing_margin_percent").maybeSingle(),
    listQorixProducts({}, { reloadKey: fresh }),
  ]);

  const margin = Number(settings?.value ?? 50);
  const byId = new Map((overrides ?? []).map((o) => [o.product_id, o]));
  const { registerNewProducts } = await import("@/lib/new-products.server");
  const newIds = await registerNewProducts(((out.products ?? []) as QorixProduct[]).map((p) => p.id), new Set(byId.keys()));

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
      hidden: newIds.has(p.id) ? true : (o?.hidden ?? false),
      featured: o?.featured ?? false,
      sort_order: o?.sort_order ?? null,
      selling_price: selling,
      order_theme: (o as { order_theme?: string } | undefined)?.order_theme ?? "default",
      guide_video_url: (o as { guide_video_url?: string | null } | undefined)?.guide_video_url ?? null,
      pending_review: newIds.has(p.id) || ((o as { pending_review?: boolean } | undefined)?.pending_review ?? false),
    };
  });

  return {
    ok: out.ok,
    error: out.error,
    margin,
    products,
    categories: out.categories ?? [],
    db,
  };
}

export const listAdminProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db: _db, ...rest } = await buildAdminCatalogue(context.userId, false);
    return rest;
  });

/**
 * Manual "Sync catalogue": re-reads every product straight from the supplier
 * API with caching disabled and reports what changed.
 */
export const syncCatalogue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db, ...cat } = await buildAdminCatalogue(context.userId, true);
    if (!cat.ok) {
      return { ok: false as const, error: cat.error ?? "Could not reach the supplier API.", total: 0, synced_at: null as string | null };
    }
    const syncedAt = new Date().toISOString();
    await db
      .from("bot_settings")
      .upsert({ key: "catalogue_synced_at", value: syncedAt }, { onConflict: "key" });

    // Drop customisations for products the supplier no longer offers.
    const liveIds = new Set(cat.products.map((p) => p.id));
    const { data: overrideRows } = await db.from("product_overrides").select("product_id");
    const stale = (overrideRows ?? []).map((r) => r.product_id).filter((id) => !liveIds.has(id));

    return {
      ok: true as const,
      error: null,
      total: cat.products.length,
      categories: cat.categories.length,
      stale: stale.length,
      synced_at: syncedAt,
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
        order_theme: z.enum(["default", "wizard"]).optional(),
        guide_video_url: z.string().max(500).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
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
        // Turning a product on is the admin's approval of a new supplier product.
        ...(data.hidden === false ? { pending_review: false } : {}),
        featured: data.featured ?? false,
        sort_order: data.sort_order ?? null,
        order_theme: data.order_theme ?? "default",
        guide_video_url: clean(data.guide_video_url),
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
    const db = await assertAdmin(context.userId, context.claims);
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
        order_theme: (prev as { order_theme?: string } | undefined)?.order_theme ?? "default",
        guide_video_url: (prev as { guide_video_url?: string | null } | undefined)?.guide_video_url ?? null,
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
    const db = await assertAdmin(context.userId, context.claims);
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
  estimated_profit: number | null;
  estimated_cost: number | null;
  profit_estimated: boolean;
  status: string;
  customer_name: string | null;
  customer_email: string | null;
  /** WhatsApp number the customer entered at checkout. */
  customer_phone: string | null;
  payment_method: string | null;
  txid: string | null;
  qorix_order_id: string | null;
  delivered_content: string | null;
  notes: string | null;
  paid_at: string | null;
  created_at: string;
};

/** Reads every row by paging past the 1000-row API cap. */
async function fetchAllRows<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw error instanceof Error ? error : new Error(String((error as { message?: string }).message ?? error));
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

async function loadAccountingCosts(db: Awaited<ReturnType<typeof admin>>, includeSupplier = true) {
  // Read raw supplier prices without hydrating unrelated stock or changing pricing.
    const { qorixFetch } = await import("@/lib/qorix.server");
    const [supplier, inhouse] = await Promise.all([
      includeSupplier
        ? qorixFetch("/products?channel=website", {}, { fresh: true })
        : Promise.resolve(null),
      fetchAllRows((a, b) => db.from("inhouse_products").select("id, cost_usd, active, archived").order("id").range(a, b)),
    ]);
    const costs = new Map<string, number | null>();
    if (supplier?.ok === true && Array.isArray(supplier["products"])) {
      for (const p of supplier["products"] as QorixProduct[]) {
        costs.set(String(p.id), p.price == null ? null : Number(p.price));
      }
    }
    for (const p of inhouse) costs.set(`inhouse:${p.id}`, p.cost_usd == null ? null : Number(p.cost_usd));
    return { costs, inhouse };
}

export const listAdminOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOrder[]> => {
    const db = await assertAdmin(context.userId, context.claims);
    const { expireStaleOrders } = await import("@/lib/orders-expiry.server");
    await expireStaleOrders();
    const data = await fetchAllRows((a, b) =>
      db.from("orders").select("*").order("created_at", { ascending: false }).order("id").range(a, b),
    );
    const { costs } = await loadAccountingCosts(db, data.some((r) => !r.product_id.startsWith("inhouse:")));
    return (data ?? []).map((r) => ({
      id: r.id,
      order_no: r.order_no,
      product_id: r.product_id,
      product_name: r.product_name,
      quantity: r.quantity,
      unit_price: Number(r.unit_price),
      total: Number(r.total),
      estimated_profit: orderAccounting({ ...r, total: Number(r.total) }, costs.get(r.product_id) ?? null).profit,
      estimated_cost: orderAccounting({ ...r, total: Number(r.total) }, costs.get(r.product_id) ?? null).cost,
      profit_estimated: r.unit_cost_usd == null,
      status: r.status,
      customer_name: r.customer_name,
      customer_email: r.customer_email,
      customer_phone:
        (r as { customer_phone?: string | null }).customer_phone || phoneFromNotes(r.notes),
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
    const db = await assertAdmin(context.userId, context.claims);
    const { data: existing } = await db
      .from("orders")
      .select("*")
      .eq("order_no", data.order_no)
      .maybeSingle();

    const patch: { status?: string; notes?: string; paid_at?: string } = {};
    if (data.status) patch.status = data.status;
    if (data.notes !== undefined) patch.notes = data.notes;
    if (data.status === "paid" || data.status === "completed") {
      if (!existing?.paid_at) patch.paid_at = new Date().toISOString();
    }
    const { error } = await db.from("orders").update(patch).eq("order_no", data.order_no);
    if (error) throw new Error(error.message);

    // Customer emails on a status change made from the admin panel.
    const row = existing as Record<string, unknown> | null;
    if (row && data.status && data.status !== String(row["status"] ?? "")) {
      const base = {
        orderNo: data.order_no,
        productId: String(row["product_id"] ?? ""),
        productName: String(row["product_name"] ?? ""),
        quantity: Number(row["quantity"] ?? 1),
        unitPrice: Number(row["unit_price"] ?? 0),
        discount: Number(row["discount"] ?? 0),
        couponCode: String(row["coupon_code"] ?? ""),
        total: Number(row["total"] ?? 0),
        customerName: String(row["customer_name"] ?? ""),
        customerEmail: String(row["customer_email"] ?? ""),
        paymentMethod: String(row["payment_method"] ?? ""),
        txid: String(row["txid"] ?? ""),
        placedAt: String(row["created_at"] ?? ""),
      };
      const notify = await import("@/lib/email/notify.server");
      if (data.status === "cancelled") {
        await notify.sendCancelledEmail(base);
      } else if (data.status === "completed") {
        await notify.sendDeliveredEmail({ ...base, delivery: row["delivered_content"] ?? "" });
      }
    }
    return { ok: true as const };
  });

/**
 * Re-run supplier (API) fulfilment for an order that was paid but never
 * delivered — e.g. the supplier balance ran out. Safe to press twice: an
 * already completed order is returned untouched.
 */
export const retryOrderFulfillment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ order_no: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data: row } = await db
      .from("orders")
      .select("*")
      .eq("order_no", data.order_no)
      .maybeSingle();
    if (!row) throw new Error("Order not found.");
    const hasDelivery = Array.isArray(row.delivered_content)
      ? row.delivered_content.some((x) => String(x ?? "").trim())
      : !!String(row.delivered_content ?? "").trim();
    if (row.status === "completed" && hasDelivery) {
      return { ok: true as const, status: "completed" as const, error: null };
    }

    const { fulfilPaidOrder, syncSupplierOrder } = await import("@/lib/payments/fulfil.server");
    // A supplier order already exists: never place a second one, just pull it.
    if (row.qorix_order_id || row.fulfil_status === "awaiting_supplier") {
      const s = await syncSupplierOrder(String(row.order_no));
      return { ok: s.ok, status: s.ok ? ("completed" as const) : ("paid" as const), error: s.error };
    }
    const out = await fulfilPaidOrder({
      order_no: String(row.order_no),
      product_id: String(row.product_id),
      product_name: String(row.product_name),
      quantity: Number(row.quantity),
      total: Number(row.total),
      status: "paid",
      customer_name: row.customer_name,
      customer_email: row.customer_email,
      payment_method: row.payment_method,
      txid: row.txid,
      unit_price: row.unit_price,
      discount: row.discount,
      coupon_code: row.coupon_code,
      created_at: row.created_at,
    });
    return { ok: out.ok, status: out.status, error: out.ok ? null : (out.error ?? "Fulfillment failed") };
  });

/** "Retry order": re-reads the supplier order and copies any new/changed delivery details. */
export const syncOrderFromSupplier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ order_no: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId, context.claims);
    const { syncSupplierOrder } = await import("@/lib/payments/fulfil.server");
    const s = await syncSupplierOrder(data.order_no);
    return { ok: s.ok, changed: s.changed, error: s.error };
  });

/**
 * Manual delivery: the admin pastes the account credentials / codes exactly as
 * they should reach the buyer. The order is completed, the content is stored so
 * it shows on the tracking + confirmation pages, and the delivery email is sent.
 */
export const manualDeliverOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        order_no: z.string().min(1),
        content: z.string().trim().min(1).max(20000),
        send_email: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data: row } = await db
      .from("orders")
      .select("*")
      .eq("order_no", data.order_no)
      .maybeSingle();
    if (!row) throw new Error("Order not found.");

    const lines = data.content.split("\n").map((l) => l.replace(/\s+$/, ""));
    const { error } = await db
      .from("orders")
      .update({
        status: "completed",
        delivered_content: lines,
        paid_at: row.paid_at ?? new Date().toISOString(),
      })
      .eq("order_no", data.order_no);
    if (error) throw new Error(error.message);

    let emailed = false;
    if (data.send_email !== false && row.customer_email) {
      const notify = await import("@/lib/email/notify.server");
      await notify.sendDeliveredEmail({
        orderNo: String(row.order_no),
        productId: String(row.product_id ?? ""),
        productName: String(row.product_name ?? ""),
        quantity: Number(row.quantity ?? 1),
        unitPrice: Number(row.unit_price ?? 0),
        discount: Number(row.discount ?? 0),
        couponCode: String(row.coupon_code ?? ""),
        total: Number(row.total ?? 0),
        customerName: String(row.customer_name ?? ""),
        customerEmail: String(row.customer_email ?? ""),
        paymentMethod: String(row.payment_method ?? ""),
        txid: String(row.txid ?? ""),
        placedAt: String(row.created_at ?? ""),
        // Manual credentials stay behind the authenticated order page. The
        // email only notifies the buyer and links them back to that page.
        delivery: "",
      });
      emailed = true;
    }
    return { ok: true as const, emailed };
  });

/* ─── dashboard ───────────────────────────────────────────── */

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const DHAKA_MS = 6 * 3600_000;
    const since = new Date(Math.floor((Date.now() + DHAKA_MS) / 86_400_000) * 86_400_000 - DHAKA_MS);

    const [orders, apiOut, hiddenCount, recent, qorixBalance, accounting] = await Promise.all([
      fetchAllRows((a, b) =>
        db.from("orders").select("id, product_id, quantity, unit_cost_usd, total, status, created_at, paid_at").order("created_at").order("id").range(a, b),
      ).then((data) => ({ data })),
      listQorixProducts(),
      db.from("product_overrides").select("product_id", { count: "exact", head: true }).eq("hidden", true),
      db
        .from("orders")
        .select("id, order_no, product_name, total, status, customer_email, payment_method, created_at")
        .order("created_at", { ascending: false })
        .limit(6),
      getQorixBalance(),
      loadAccountingCosts(db),
    ]);

    const rows = (orders.data ?? []).map((r) => ({ ...r, ...orderAccounting({ ...r, total: Number(r.total) }, accounting.costs.get(r.product_id) ?? null) }));
    const totals = sumAccounting(rows);
    const paid = (s: unknown) => s === "completed" || s === "paid";
    const revenue = rows.filter((r) => paid(r.status)).reduce((sum, r) => sum + Number(r.total ?? 0), 0);

    // revenue + order count per day for the last 7 days (real data only)
    const days: { day: string; revenue: number; orders: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const start = new Date(since);
      start.setDate(start.getDate() - i);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      const inDay = rows.filter((r) => {
        const d = paid(r.status) ? accountingDate(r) : new Date(r.created_at);
        return d >= start && d < end;
      });
      days.push({
        day: new Date(start.getTime() + DHAKA_MS).toISOString().slice(0, 10),
        revenue: inDay.filter((r) => paid(r.status)).reduce((s, r) => s + Number(r.total ?? 0), 0),
        orders: inDay.length,
      });
    }

    const totalProducts = (apiOut.products ?? []).length + accounting.inhouse.filter((p) => !p.archived).length;
    const hidden = hiddenCount.count ?? 0;

    const todayStart = bangladeshDayStart(Date.now());
    const todayEnd = todayStart + 86_400_000;
    const todayRows = rows.filter((r) => Date.parse(r.created_at) >= todayStart && Date.parse(r.created_at) < todayEnd);
    const todayTotals = sumAccounting(rows.filter((r) => accountingDate(r).getTime() >= todayStart && accountingDate(r).getTime() < todayEnd));
    const todayRevenue = todayTotals.revenue;
    const todayProfit = todayTotals.profit;

    return {
      revenue,
      totalCost: totals.cost,
      totalProfit: totals.profit,
      missingCosts: totals.missingCosts,
      estimatedOrders: totals.estimatedOrders,
      todayCost: todayTotals.cost,
      todayMissingCosts: todayTotals.missingCosts,
      todayEstimatedOrders: todayTotals.estimatedOrders,
      totalOrders: rows.length,
      ordersToday: todayRows.length,
      todayRevenue,
      todayProfit,
      pending: rows.filter((r) => r.status === "pending").length,
      completed: rows.filter((r) => r.status === "completed").length,
      failed: rows.filter((r) => r.status === "failed" || r.status === "cancelled").length,
      products: totalProducts,
      visible: Math.max((apiOut.products ?? []).length - hidden, 0) + accounting.inhouse.filter((p) => p.active && !p.archived).length,
      hidden,
      days,
      recentOrders: (recent.data ?? []).map((r) => ({
        id: String(r.id),
        orderNo: String(r.order_no ?? ""),
        product: String(r.product_name ?? ""),
        total: Number(r.total ?? 0),
        status: String(r.status ?? ""),
        email: r.customer_email ? String(r.customer_email) : null,
        method: r.payment_method ? String(r.payment_method) : null,
        createdAt: String(r.created_at ?? ""),
      })),
      catalogueOk: apiOut.ok,
      catalogueError: apiOut.error,
      qorixBalance: qorixBalance.ok
        ? { balance: qorixBalance.balance, currency: qorixBalance.currency }
        : null,
      qorixBalanceError: qorixBalance.ok ? null : (qorixBalance.error ?? "Could not load API balance"),
    };
  });

/* ─── supplier API key (Qorix) ────────────────────────────── */

export const checkQorixApiKey = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.claims);
    const { qorixKey, verifyQorixKey, clearQorixKeyCache } = await import("@/lib/qorix.server");
    clearQorixKeyCache();
    const key = await qorixKey();
    if (!key) {
      return { ok: false as const, saved: false as const, masked: "", balance: null as number | null, currency: "USD", message: "No API key saved yet." };
    }
    const check = await verifyQorixKey(key);
    const balance = check.ok ? await getQorixBalance() : null;
    return {
      ok: check.ok,
      saved: true as const,
      masked: `${key.slice(0, 4)}••••${key.slice(-4)}`,
      balance: balance?.ok ? balance.balance : null,
      currency: balance?.currency ?? "USD",
      message: check.ok ? "API key is working." : check.message,
    };
  });

export const saveQorixApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ apiKey: z.string().min(8) }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const apiKey = data.apiKey.trim();
    const { verifyQorixKey, clearQorixKeyCache, QORIX_KEY_SETTING } = await import("@/lib/qorix.server");
    const check = await verifyQorixKey(apiKey);
    if (!check.ok) return { ok: false as const, message: check.message };
    const { error } = await db
      .from("bot_settings")
      .upsert({ key: QORIX_KEY_SETTING, value: apiKey, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return { ok: false as const, message: error.message };
    clearQorixKeyCache();
    return { ok: true as const, message: "API key saved and verified." };
  });

/* ─── payments (Binance keys) ─────────────────────────────── */


export const checkBinanceStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.claims);
    try {
      const { checkBinanceKeys } = await import("@/lib/binance.server");
      return await checkBinanceKeys();
    } catch (e) {
      return {
        ok: false as const,
        saved: false as const,
        message: e instanceof Error ? e.message : "Could not reach Binance.",
      };
    }
  });

export const saveBinanceKeys = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ apiKey: z.string().min(1), secretKey: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const apiKey = data.apiKey.trim();
    const secretKey = data.secretKey.trim();
    if (apiKey.length < 10 || secretKey.length < 10) {
      return { ok: false as const, message: "Please enter both API Key and Secret Key correctly." };
    }
    const { validateCreds } = await import("@/lib/binance.server");
    const check = await validateCreds({ apiKey, secretKey });
    if (!check.ok) return { ok: false as const, message: check.message };

    const { error } = await db
      .from("binance_credentials")
      .upsert({ id: 1, api_key: apiKey, api_secret: secretKey }, { onConflict: "id" });
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const, message: "Binance API keys saved and verified." };
  });

/* ─── email ───────────────────────────────────────────────── */

export const getEmailStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.claims);
    const { getEmailConfig } = await import("@/lib/email/resend.server");
    const cfg = await getEmailConfig();
    return {
      apiKeyConfigured: cfg.apiKeyConfigured,
      apiKeySource: cfg.apiKeySource,
      masterEnabled: cfg.masterEnabled,
      from: cfg.from,
      fromName: cfg.fromName,
      fromAddress: cfg.fromAddress,
      replyTo: cfg.replyTo,
      notifyEmail: cfg.notifyEmail,
      toggles: cfg.toggles,
    };
  });

export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ to: z.string().email() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { sendResendEmail, getEmailBrand, getEmailConfig } = await import("@/lib/email/resend.server");
    const cfg = await getEmailConfig();
    const { data: recovery } = await db
      .from("bot_settings")
      .select("value")
      .eq("key", "admin_ip_recovery_email")
      .maybeSingle();
    const requested = data.to.trim().toLowerCase();
    const allowed = new Set(
      [cfg.notifyEmail, recovery?.value, (context.claims as { email?: unknown } | undefined)?.email]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .map((value) => value.trim().toLowerCase()),
    );
    if (!allowed.has(requested)) {
      throw new Error("Test emails can only be sent to a configured administrator address.");
    }
    const { testEmail } = await import("@/lib/email/templates");
    const { siteName, logoUrl } = await getEmailBrand();
    const tpl = testEmail({ siteName, logoUrl });
    const res = await sendResendEmail({
      to: requested,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      kind: "test",
      tags: [{ name: "type", value: "test" }],
    });
    if (!res.ok) return { ok: false as const, message: res.error ?? "Send failed" };
    return { ok: true as const, message: `Test email sent to ${requested}` };
  });

/** Render one email template with sample data so the admin can preview it. */
export const previewEmailTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId, context.claims);
    const { getEmailBrand, siteBaseUrl, EMAIL_LOGO_SRC } = await import("@/lib/email/resend.server");
    const { EMAIL_LOGO_BASE64 } = await import("@/lib/email/logo-data");
    const tpls = await import("@/lib/email/templates");
    const { siteName, logoUrl } = await getEmailBrand();
    const origin = siteBaseUrl();
    const trackUrl = `${origin}/order/confirmation?order=QX-8H2K4P&email=rahim%40example.com`;

    let built: { subject: string; html: string; text: string };
    switch (data.id) {
      case "order_receipt":
        built = tpls.orderReceiptEmail({
          siteName,
          logoUrl,
          customerName: "Rahim Ahmed",
          orderNo: "QX-8H2K4P",
          productName: "Netflix Premium — 1 Month (Private)",
          quantity: 2,
          total: 9.98,
          paymentMethod: "eps",
          txid: "9f31c4ab72e5",
          trackUrl,
        });
        break;
      case "order_delivered":
        built = tpls.orderDeliveredEmail({
          siteName,
          logoUrl,
          customerName: "Rahim Ahmed",
          orderNo: "QX-8H2K4P",
          productId: "netflix-premium-1m",
          productName: "Netflix Premium — 1 Month (Private)",
          quantity: 2,
          total: 9.98,
          paymentMethod: "eps",
          txid: "9f31c4ab72e5",
          delivery: "email: demo@mail.com\npassword: Sample-Pass-42\nprofile: 1",
          trackUrl,
        });
        break;
      case "admin_new_order":
        built = tpls.adminNewOrderEmail({
          siteName,
          logoUrl,
          orderNo: "QX-8H2K4P",
          productId: "netflix-premium-1m",
          unitPrice: 4.99,
          discount: 0,
          couponCode: "WELCOME10",
          placedAt: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          productName: "Netflix Premium — 1 Month (Private)",
          quantity: 2,
          total: 9.98,
          customerName: "Rahim Ahmed",
          customerEmail: "rahim@example.com",
          paymentMethod: "binance",
          txid: "9f31c4ab72e5",
          status: "pending",
          adminUrl: `${origin}/admin/orders`,
        });
        break;
      case "order_cancelled":
        built = tpls.orderCancelledEmail({
          siteName,
          logoUrl,
          customerName: "Rahim Ahmed",
          orderNo: "QX-8H2K4P",
          productName: "Netflix Premium — 1 Month (Private)",
          quantity: 2,
          total: 9.98,
          supportUrl: `${origin}/track?order=QX-8H2K4P`,
        });
        break;
      case "test":
        built = tpls.testEmail({ siteName, logoUrl });
        break;
      default:
        throw new Error("Unknown email template");
    }

    // Real emails attach the logo as an inline cid image; browsers cannot load
    // cid:, so the preview swaps in the same logo as a data URI.
    const html = built.html.replaceAll(EMAIL_LOGO_SRC, `data:image/png;base64,${EMAIL_LOGO_BASE64}`);
    return { subject: built.subject, html };
  });

/* ─── analytics ───────────────────────────────────────────── */

export type AnalyticsPoint = { bucket: string; revenue: number; profit: number | null; orders: number };
export type AnalyticsResult = {
  from: string;
  to: string;
  granularity: "hour" | "day" | "month";
  estimatedOrders: number;
  missingCosts: number;
  totals: {
    revenue: number;
    cost: number | null;
    profit: number | null;
    orders: number;
    paidOrders: number;
    pending: number;
    cancelled: number;
    refunded: number;
    units: number;
    aov: number;
    conversion: number;
  };
  previous: { revenue: number; profit: number | null; orders: number; paidOrders: number };
  series: AnalyticsPoint[];
  topProducts: Array<{ name: string; units: number; revenue: number; cost: number | null; profit: number | null }>;
  byPayment: Array<{ method: string; orders: number; revenue: number }>;
  byStatus: Array<{ status: string; orders: number; revenue: number }>;
};

const PAID = new Set(["paid", "completed"]);

export const getAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ from: z.string(), to: z.string() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<AnalyticsResult> => {
    const db = await assertAdmin(context.userId, context.claims);
    const from = new Date(data.from);
    const to = new Date(data.to);
    const span = Math.max(1, to.getTime() - from.getTime());
    const prevFrom = new Date(from.getTime() - span);

    const { costs } = await loadAccountingCosts(db);

    const rows = await fetchAllRows((a, b) =>
      db
        .from("orders")
        .select("id, product_id, unit_cost_usd, total, quantity, status, payment_method, product_name, created_at, paid_at")
        .order("created_at", { ascending: true })
        .order("id")
        .range(a, b),
    );

    const all = (rows ?? []).map((r) => ({
      total: Number(r.total ?? 0),
      quantity: Number(r.quantity ?? 1),
      status: String(r.status ?? "pending"),
      method: String(r.payment_method ?? "unknown"),
      name: String(r.product_name ?? "—"),
      productId: r.product_id,
      ...orderAccounting({ ...r, total: Number(r.total) }, costs.get(r.product_id) ?? null),
      at: PAID.has(r.status) ? accountingDate(r) : new Date(r.created_at),
    }));
    const current = all.filter((r) => r.at >= from && r.at <= to);
    const prev = all.filter((r) => r.at >= prevFrom && r.at < from);

    const hours = span / 3_600_000;
    const granularity: "hour" | "day" | "month" = hours <= 48 ? "hour" : hours <= 24 * 120 ? "day" : "month";
    const keyOf = (d: Date) => {
      const iso = new Date(d.getTime() + 6 * 3600_000).toISOString();
      if (granularity === "hour") return iso.slice(0, 13) + ":00";
      if (granularity === "day") return iso.slice(0, 10);
      return iso.slice(0, 7);
    };

    const buckets = new Map<string, AnalyticsPoint>();
    const step = granularity === "hour" ? 3_600_000 : 86_400_000;
    if (granularity !== "month") {
      for (let t = from.getTime(); t <= to.getTime(); t += step) {
        const k = keyOf(new Date(t));
        if (!buckets.has(k)) buckets.set(k, { bucket: k, revenue: 0, profit: 0, orders: 0 });
      }
    }

    const products = new Map<string, { name: string; units: number; revenue: number; cost: number | null; profit: number | null }>();
    const payments = new Map<string, { method: string; orders: number; revenue: number }>();
    const statuses = new Map<string, { status: string; orders: number; revenue: number }>();

    let revenue = 0;
    let orders = 0;
    let paidOrders = 0;
    let pending = 0;
    let cancelled = 0;
    let refunded = 0;
    let units = 0;

    for (const r of current) {
      orders += 1;
      const paid = PAID.has(r.status);
      const rev = paid ? r.total : 0;
      if (paid) {
        paidOrders += 1;
        revenue += rev;
        units += r.quantity;
      }
      if (r.status === "pending") pending += 1;
      if (r.status === "cancelled") cancelled += 1;
      if (r.status === "refunded") refunded += 1;

      const k = keyOf(r.at);
      const b = buckets.get(k) ?? { bucket: k, revenue: 0, profit: 0, orders: 0 };
      b.orders += 1;
      b.revenue += rev;
      b.profit = b.profit === null || r.profit === null ? null : Math.round((b.profit + r.profit) * 100) / 100;
      buckets.set(k, b);

      if (paid) {
        const p = products.get(r.productId) ?? { name: r.name, units: 0, revenue: 0, cost: 0, profit: 0 };
        p.units += r.quantity;
        p.revenue += rev;
        p.profit = p.profit === null || r.profit === null ? null : Math.round((p.profit + r.profit) * 100) / 100;
        p.cost = p.cost === null || r.cost === null ? null : Math.round((p.cost + r.cost) * 100) / 100;
        products.set(r.productId, p);
      }

      const pay = payments.get(r.method) ?? { method: r.method, orders: 0, revenue: 0 };
      pay.orders += 1;
      pay.revenue += rev;
      payments.set(r.method, pay);

      const st = statuses.get(r.status) ?? { status: r.status, orders: 0, revenue: 0 };
      st.orders += 1;
      st.revenue += r.total;
      statuses.set(r.status, st);
    }

    const prevPaid = prev.filter((r) => PAID.has(r.status));
    const prevRevenue = prevPaid.reduce((s, r) => s + r.total, 0);

    const totals = sumAccounting(current);
    const previousTotals = sumAccounting(prev);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      granularity,
      estimatedOrders: totals.estimatedOrders,
      missingCosts: totals.missingCosts,
      totals: {
        revenue,
        cost: totals.cost,
        profit: totals.profit,
        orders,
        paidOrders,
        pending,
        cancelled,
        refunded,
        units,
        aov: paidOrders ? revenue / paidOrders : 0,
        conversion: orders ? (paidOrders / orders) * 100 : 0,
      },
      previous: {
        revenue: prevRevenue,
        profit: previousTotals.profit,
        orders: prev.length,
        paidOrders: prevPaid.length,
      },
      series: [...buckets.values()].sort((a, b) => a.bucket.localeCompare(b.bucket)),
      topProducts: [...products.values()].sort((a, b) => b.revenue - a.revenue),
      byPayment: [...payments.values()].sort((a, b) => b.revenue - a.revenue),
      byStatus: [...statuses.values()].sort((a, b) => b.orders - a.orders),
    };
  });

/* ─── category logos + product assignment ─────────────────── */

export type AdminCategory = {
  id: string;
  name: string;
  product_count: number;
  icon_url: string | null;
  custom: boolean;
};

export type AdminCategoryProduct = {
  id: string;
  name: string;
  image_url: string | null;
  supplier_category_id: string | null;
};

function parseIdList(v: string | null | undefined): string[] | null {
  if (!v) return null;
  try {
    const arr = JSON.parse(v);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : null;
  } catch {
    return null;
  }
}

/** Supplier categories with the admin-uploaded logo and admin product assignment. */
export const listAdminCategories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);

    const [{ data: settings }, out] = await Promise.all([
      db.from("bot_settings").select("key, value").or("key.like.category_icon:%,key.like.category_products:%"),
      listQorixProducts(),
    ]);

    const icons = new Map<string, string>();
    const assigned: Record<string, string[]> = {};
    for (const row of settings ?? []) {
      if (row.key.startsWith("category_icon:")) {
        const url = (row.value ?? "").toString().trim();
        if (url) icons.set(row.key.slice("category_icon:".length), url);
      } else if (row.key.startsWith("category_products:")) {
        const ids = parseIdList(row.value);
        if (ids) assigned[row.key.slice("category_products:".length)] = ids;
      }
    }

    const products: AdminCategoryProduct[] = ((out.products ?? []) as QorixProduct[]).map((p) => ({
      id: p.id,
      name: p.name,
      image_url: p.image_url ?? null,
      supplier_category_id: p.category_id ?? null,
    }));

    const membersOf = (cid: string) =>
      assigned[cid] ?? products.filter((p) => p.supplier_category_id === cid).map((p) => p.id);

    const categories: AdminCategory[] = (
      (out.categories ?? []) as Array<{ id: string; name: string }>
    ).map((c) => ({
      id: c.id,
      name: c.name,
      product_count: membersOf(c.id).length,
      icon_url: icons.get(c.id) ?? null,
      custom: !!assigned[c.id],
    }));

    const members: Record<string, string[]> = {};
    for (const c of categories) members[c.id] = membersOf(c.id);

    return { ok: out.ok, error: out.error, categories, products, members };
  });

/** Save (or clear) the logo for one category. */
export const saveCategoryIcon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ category_id: z.string().min(1), icon_url: z.string().max(2000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { error } = await db
      .from("bot_settings")
      .upsert({ key: `category_icon:${data.category_id}`, value: data.icon_url.trim() }, { onConflict: "key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Save which products belong to a category (reset = go back to supplier default). */
export const saveCategoryProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        category_id: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
        product_ids: z.array(z.string().min(1).max(200)).max(5000),
        reset: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const key = `category_products:${data.category_id}`;
    if (data.reset) {
      const { error } = await db.from("bot_settings").delete().eq("key", key);
      if (error) throw new Error(error.message);
      return { ok: true as const };
    }
    const ids = [...new Set(data.product_ids)];
    const { error } = await db
      .from("bot_settings")
      .upsert({ key, value: JSON.stringify(ids) }, { onConflict: "key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ─── coupons ─────────────────────────────────────────────── */

export type AdminCoupon = {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  min_total: number;
  max_uses: number | null;
  used_count: number;
  product_id: string | null;
  note: string | null;
  active: boolean;
  expires_at: string | null;
  created_at: string;
};

const couponInput = z.object({
  id: z.string().uuid().optional(),
  code: z.string().min(3).max(40),
  discount_type: z.enum(["percent", "fixed"]),
  discount_value: z.number().positive(),
  min_total: z.number().min(0).default(0),
  max_uses: z.number().int().min(1).nullable().optional(),
  product_id: z.string().max(200).nullable().optional(),
  note: z.string().max(300).nullable().optional(),
  active: z.boolean().default(true),
  expires_at: z.string().nullable().optional(),
});

/** All coupon codes, newest first. */
export const listCoupons = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data, error } = await db
      .from("coupons")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { coupons: (data ?? []) as unknown as AdminCoupon[] };
  });

/** Create or update one coupon. */
export const saveCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => couponInput.parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const row = {
      code: data.code.trim().toUpperCase(),
      discount_type: data.discount_type,
      discount_value: data.discount_value,
      min_total: data.min_total ?? 0,
      max_uses: data.max_uses ?? null,
      product_id: data.product_id?.trim() ? data.product_id.trim() : null,
      note: data.note?.trim() ? data.note.trim() : null,
      active: data.active,
      expires_at: data.expires_at?.trim() ? new Date(data.expires_at).toISOString() : null,
    };
    const q = data.id
      ? db.from("coupons").update(row).eq("id", data.id)
      : db.from("coupons").insert(row);
    const { error } = await q;
    if (error) {
      throw new Error(
        error.code === "23505" ? "That coupon code already exists." : error.message,
      );
    }
    return { ok: true as const };
  });

/** Turn a coupon on or off without deleting it. */
export const toggleCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { error } = await db.from("coupons").update({ active: data.active }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const deleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { error } = await db.from("coupons").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ─── sidebar alerts ──────────────────────────────────────── */

export const getAdminAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [fresh, needAction, tickets] = await Promise.all([
      db.from("orders").select("id", { count: "exact", head: true })
        .eq("status", "pending").gte("created_at", new Date(Date.now() - 30 * 60 * 1000).toISOString()),
      db.from("orders").select("id", { count: "exact", head: true })
        .in("status", ["paid", "processing"]).gte("created_at", since),
      db.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", "open"),
    ]);
    return {
      orders: (fresh.count ?? 0) + (needAction.count ?? 0),
      tickets: tickets.count ?? 0,
    };
  });

/** Admin-only live check that the saved Pay Kori API key is accepted. */
export const testPaykoriConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.claims);
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { paykoriConfig, testConnection } = await import("@/lib/paykori.server");
    const cfg = paykoriConfig(await loadPaymentSettings());
    const r = await testConnection(cfg);
    return { ...r, enabled: cfg.enabled };
  });

export const testZinipayConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.claims);
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { zinipayConfig, testZinipay } = await import("@/lib/zinipay.server");
    const cfg = zinipayConfig(await loadPaymentSettings());
    return { ...await testZinipay(cfg), enabled: cfg.enabled, testMode: cfg.apiKey.startsWith('sandbox_test_'), keyHint: cfg.apiKey ? `••••${cfg.apiKey.slice(-4)}` : '' };
  });

export const testOxapayConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.claims);
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { oxapayConfig, testOxapay } = await import("@/lib/oxapay.server");
    const cfg = oxapayConfig(await loadPaymentSettings());
    return { ...await testOxapay(cfg), enabled: cfg.enabled, keyHint: cfg.apiKey ? `••••${cfg.apiKey.slice(-4)}` : "" };
  });

/** Write-only: admins save the OxaPay merchant key; it is never returned to the browser. */
export const saveOxapayApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ apiKey: z.string().trim().min(8).max(200).regex(/^[A-Za-z0-9_\-.]+$/, "Invalid API key format") }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId, context.claims);
    const db = await admin();
    const { error } = await db.from("payment_credentials" as never).upsert({ name: "oxapay_api_key", value: data.apiKey, updated_at: new Date().toISOString() } as never, { onConflict: "name" });
    if (error) throw new Error("Could not save the API key. Please try again.");
    return { ok: true };
  });

/** Write-only: admins save the ZiniPay key; it is never returned to the browser. */
export const saveZinipayApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ apiKey: z.string().trim().min(8).max(200).regex(/^[A-Za-z0-9_\-.]+$/, "Invalid API key format") }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId, context.claims);
    const db = await admin();
    const { error } = await db.from("payment_credentials" as never).upsert({ name: "zinipay_api_key", value: data.apiKey, updated_at: new Date().toISOString() } as never, { onConflict: "name" });
    if (error) throw new Error("Could not save the API key. Please try again.");
    return { ok: true };
  });

export const testQuickCashConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.claims);
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { quickcashConfig, testQuickCash } = await import("@/lib/quickcash.server");
    const cfg = quickcashConfig(await loadPaymentSettings());
    const hint = (v: string) => (v ? `••••${v.slice(-4)}` : "");
    return { ...(await testQuickCash(cfg)), enabled: cfg.enabled, testMode: cfg.testMode,
      keyHint: hint(cfg.publicKey), secretHint: hint(cfg.apiSecret), webhookHint: hint(cfg.webhookSecret) };
  });

/** Write-only: admins save QuickCash credentials; they are never returned to the browser. */
export const saveQuickCashCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const v = z.string().trim().min(8).max(300).regex(/^[A-Za-z0-9_\-.]+$/, "Invalid key format").optional();
    return z.object({ publicKey: v, apiSecret: v, webhookSecret: v }).parse(input);
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId, context.claims);
    const db = await admin();
    const now = new Date().toISOString();
    const rows = [
      data.publicKey && { name: "quickcash_public_key", value: data.publicKey, updated_at: now },
      data.apiSecret && { name: "quickcash_api_secret", value: data.apiSecret, updated_at: now },
      data.webhookSecret && { name: "quickcash_webhook_secret", value: data.webhookSecret, updated_at: now },
    ].filter(Boolean);
    if (!rows.length) throw new Error("Enter at least one key to save.");
    const { error } = await db.from("payment_credentials" as never).upsert(rows as never, { onConflict: "name" });
    if (error) throw new Error("Could not save the keys. Please try again.");
    return { ok: true };
  });

/* ─── customer bans ───────────────────────────────────────── */

export const listBans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { data, error } = await db.from("banned_customers" as never).select("kind, value");
    if (error) throw new Error(error.message);
    return (data ?? []) as { kind: string; value: string }[];
  });

export const setCustomerBan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        email: z.string().max(320).nullable().optional(),
        phone: z.string().max(40).nullable().optional(),
        banned: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId, context.claims);
    const { banKeys } = await import("./ban");
    const keys = banKeys(data.email, data.phone);
    if (!keys.length) throw new Error("No email or phone to ban.");
    for (const k of keys) {
      const q = db.from("banned_customers" as never);
      const { error } = data.banned
        ? await q.upsert(k as never, { onConflict: "kind,value" })
        : await q.delete().eq("kind" as never, k.kind as never).eq("value" as never, k.value as never);
      if (error) throw new Error(error.message);
    }
    return { ok: true as const };
  });
