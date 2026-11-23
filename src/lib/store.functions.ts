import { customPriceProfitable, minProfitFloor, resolveCustomPrice } from "@/lib/min-profit";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { type QorixCategory } from "@/lib/qorix.server";
import { getCatalogueProduct as getQorixProduct, listCatalogueProducts as listQorixProducts, type CatalogueProduct } from "@/lib/catalogue.server";
import { verifyPayment as verifyAnyPayment } from "@/lib/payments/verify.server";
import { publicDb } from "@/lib/public-db.server";
import { BULK_KEY_PREFIX, parseBulkTiers, bulkDiscount, type BulkTier } from "@/lib/bulk-discount";
import { couponDiscount } from "@/lib/coupon-discount";

async function loadBulkTiers(productId: string): Promise<BulkTier[]> {
  try {
    const { data } = await publicDb().from("bot_settings").select("value").eq("key", BULK_KEY_PREFIX + productId).maybeSingle();
    return parseBulkTiers(data?.value ?? null);
  } catch {
    return [];
  }
}

const BULK_COUPON_ERROR = "Bulk discount already added. No other coupon can be used on this order.";


type Override = {
  product_id: string;
  name: string | null;
  description: string | null;
  image_url: string | null;
  price_usd: number | null;
  badge: string | null;
  hidden: boolean;
  featured: boolean;
  sort_order: number | null;
  order_theme?: string | null;
};

type Layer = { overrides: Map<string, Override>; margin: number };
const DEFAULT_MARGIN_PERCENT = 50;

/** Local admin customisations layered on top of the supplier catalogue. */
async function loadLayer(): Promise<Layer> {
  try {
    const db = publicDb();
    const [{ data: rows }, { data: setting }] = await Promise.all([
      db.from("product_overrides").select("*"),
      db.from("bot_settings").select("value").eq("key", "pricing_margin_percent").maybeSingle(),
    ]);
    const margin = Number(setting?.value ?? 50);
    return {
      overrides: new Map((rows ?? []).map((r) => [r.product_id, r as unknown as Override])),
      margin: Number.isFinite(margin) ? margin : 50,
    };
  } catch {
    return { overrides: new Map(), margin: 50 };
  }
}

/**
 * Switches a zero-profit or loss-making custom price to the automatic markup:
 * stores the replacement price and emails the admin. Best-effort and
 * de-duplicated — the conditional update only matches while the old custom
 * price is still stored, so concurrent requests cannot double-notify.
 */
function disableUnprofitableCustomPrice(productId: string, productName: string, customPrice: number, supplierCost: number) {
  const work = (async () => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: cleared } = await supabaseAdmin
        .from("product_overrides")
        .update({ price_usd: minProfitFloor(supplierCost), updated_at: new Date().toISOString() })
        .eq("product_id", productId)
        .eq("price_usd", customPrice)
        .select("product_id");
      if (!cleared || cleared.length === 0) return; // already disabled by another request
      const { sendCustomPriceDisabledEmail } = await import("@/lib/email/notify.server");
      await sendCustomPriceDisabledEmail({ productId, productName, customPrice, supplierCost });
    } catch (e) {
      console.error("[min-profit] auto-disable failed:", e);
    }
  })();
  void import("@/lib/background.server").then(({ keepAlive }) => keepAlive(work)).catch(() => undefined);
}

function applyOverride(p: StoreProduct, layer: Layer, o?: Override): StoreProduct {
  // Own stock uses its explicit sale price and checkout theme, never supplier markup/overrides.
  if (p.id.startsWith("inhouse:")) return p;
  // p.price is supplier cost × (1 + margin); recover the cost to check for positive profit.
  const supplierCost = p.price / (1 + layer.margin / 100);
  const custom = o?.price_usd != null ? Number(o.price_usd) : null;
  // Any positive profit keeps the custom price. At cost or below, use exactly
  // the automatic markup and persist it without hiding the product.
  const customOk = custom != null && customPriceProfitable(custom, supplierCost);
  if (custom != null && !customOk) {
    disableUnprofitableCustomPrice(p.id, o?.name || p.name, custom, supplierCost);
  }
  const price = resolveCustomPrice(custom, supplierCost, p.price);
  return {
    ...p,
    name: o?.name || p.name,
    description: o?.description || p.description || null,
    image_url: o?.image_url || p.image_url || null,
    badge: o?.badge || (o?.featured ? "Featured" : p.badge) || null,
    featured: o?.featured ?? false,
    sort_order: o?.sort_order ?? null,
    price,
    old_price: p.old_price != null && p.old_price > price ? p.old_price : null,
    order_theme: o?.order_theme === "wizard" ? "wizard" : "default",
  };
}

export type StoreProduct = {
  id: string;
  name: string;
  emoji?: string | null;
  description?: string | null;
  price: number;
  old_price?: number | null;
  image_url?: string | null;
  delivery_time?: string | null;
  badge?: string | null;
  delivery_type: string;
  stock?: number;
  sold?: number;
  featured?: boolean;
  sort_order?: number | null;
  category_id?: string | null;
  category_ids?: string[];
  details?: { label: string; value: string }[];
  important_note?: string | null;
  quick_guide?: string | null;
  /** Checkout flow for this product: "default" or "wizard". */
  order_theme?: string;
  slug?: string;
};

export type StoreCategory = { id: string; name: string; emoji?: string | null; icon_url?: string | null };

/** Admin-uploaded category logos, stored as bot_settings rows `category_icon:<id>`. */
export async function loadCategoryIcons(): Promise<Map<string, string>> {
  try {
    const { data } = await publicDb()
      .from("bot_settings")
      .select("key, value")
      .like("key", "category_icon:%");
    const map = new Map<string, string>();
    for (const row of data ?? []) {
      const url = (row.value ?? "").toString().trim();
      if (url) map.set(row.key.slice("category_icon:".length), url);
    }
    return map;
  } catch {
    return new Map();
  }
}

function sellingPrice(buyingPrice: number, marginPercent = DEFAULT_MARGIN_PERCENT) {
  return Math.round(buyingPrice * (1 + marginPercent / 100) * 100) / 100;
}

function mapProduct(p: CatalogueProduct, marginPercent?: number): StoreProduct {
  if (p.inhouse) {
    const local = p.inhouse;
    const details = z.array(z.object({ label: z.string(), value: z.string() })).safeParse(local.details);
    return {
      id: p.id, name: local.name, emoji: local.emoji, description: local.description, price: Number(local.price_usd),
      old_price: local.old_price_usd, image_url: local.image_url, delivery_time: local.delivery_time, badge: local.badge,
      delivery_type: "auto", stock: local.available_stock, sold: local.sold_count, order_theme: local.order_theme,
      category_id: local.category_id, category_ids: local.category_id ? [local.category_id] : [],
      important_note: local.important_note, quick_guide: local.quick_guide, details: details.success ? details.data : [],
    };
  }
  const buy = Number(p.price ?? 0);
  const sell = sellingPrice(buy, marginPercent);
  const retail = Number(p.retail_price ?? 0);
  const oldPrice = retail > sell ? retail : null;
  const auto = p.instant === true || p.delivery_type === "auto" || p.delivery_type === "instant";
  return {
    id: p.id,
    name: p.name,
    emoji: (p as unknown as { category_emoji?: string | null }).category_emoji ?? null,
    description: p.description ?? null,
    price: sell,
    old_price: oldPrice,
    image_url: p.image_url ?? null,
    delivery_time: auto ? "Instant delivery" : "Manual delivery",
    badge: (p.featured_rank ?? 0) > 0 ? "Featured" : null,
    delivery_type: auto ? "auto" : "manual",
    stock: p.stock ?? 0,
    sold: 0,
    featured: false,
    sort_order: null,
    category_id: p.category_id ?? null,
    category_ids: p.category_id ? [p.category_id] : [],
    details: (p as unknown as { details?: { label: string; value: string }[] }).details ?? [],
    important_note: (p as unknown as { important_note?: string | null }).important_note ?? null,
    quick_guide: (p as unknown as { quick_guide?: string | null }).quick_guide ?? null,
  };
}

function mapCategory(c: QorixCategory): StoreCategory {
  return { id: c.id, name: c.name, emoji: c.emoji ?? null };
}

/** Admin ordering: products with a serial number first, then featured, then the rest. */
function byAdminOrder(a: StoreProduct, b: StoreProduct) {
  const sa = a.sort_order == null ? Number.POSITIVE_INFINITY : a.sort_order;
  const sb = b.sort_order == null ? Number.POSITIVE_INFINITY : b.sort_order;
  if (sa !== sb) return sa - sb;
  if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
  return 0;
}

function generateOrderNo() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "QX-";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/** Admin product→category assignment, stored as bot_settings rows `category_products:<id>` (JSON id list). */
export async function loadCategoryAssignments(): Promise<Map<string, string[]>> {
  try {
    const { data } = await publicDb().from("bot_settings").select("key, value").like("key", "category_products:%");
    const map = new Map<string, string[]>();
    for (const row of data ?? []) {
      try {
        const arr = JSON.parse(row.value ?? "");
        if (Array.isArray(arr)) map.set(row.key.slice("category_products:".length), arr.filter((x) => typeof x === "string"));
      } catch {
        /* ignore */
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

/** Categories with an admin assignment use it; others keep the supplier default. */
function applyAssignments(products: StoreProduct[], categoryIds: string[], assigned: Map<string, string[]>) {
  const membersByProduct = new Map<string, Set<string>>();
  for (const [cid, ids] of assigned) for (const pid of ids) {
    if (!membersByProduct.has(pid)) membersByProduct.set(pid, new Set());
    membersByProduct.get(pid)!.add(cid);
  }
  const known = new Set(categoryIds);
  return products.map((p) => {
    const set = new Set<string>();
    if (p.category_id && (!assigned.has(p.category_id) || p.id.startsWith("inhouse:"))) set.add(p.category_id);
    for (const cid of membersByProduct.get(p.id) ?? []) if (known.has(cid)) set.add(cid);
    const ids = [...set];
    return { ...p, category_ids: ids, category_id: ids[0] ?? null };
  });
}

export const listStorefront = createServerFn({ method: "GET" }).handler(async () => {
  // Live stock must never be served from a shared/edge cache.
  setResponseHeader("Cache-Control", "no-store");
  const [out, layer, icons, assigned] = await Promise.all([listQorixProducts(), loadLayer(), loadCategoryIcons(), loadCategoryAssignments()]);
  if (!out.ok) {
    return { ok: false as const, error: out.error ?? "Could not load catalogue.", categories: [] as StoreCategory[], products: [] as StoreProduct[], heroItems: [] as { id: string; name: string; image_url: string | null }[] };
  }
  const categories = (out.categories ?? []).map((c) => ({ ...mapCategory(c), icon_url: icons.get(c.id) ?? null }));
  const { registerNewProducts } = await import("@/lib/new-products.server");
  const fresh = await registerNewProducts((out.products ?? []).filter((p) => !p.id.startsWith("inhouse:")).map((p) => p.id), new Set(layer.overrides.keys()));
  const mapped = (out.products ?? [])
    .filter((p) => !fresh.has(p.id) && !layer.overrides.get(p.id)?.hidden)
    // Supplier stock-outs are hidden automatically and reappear on restock
    // (stock is re-read live on every request).
    .filter((p) => p.in_stock !== false && !(typeof p.stock === "number" && p.stock <= 0))
    .map((p) => applyOverride(mapProduct(p, layer.margin), layer, layer.overrides.get(p.id)))
    .sort(byAdminOrder);
  const { buildSlugMap } = await import("@/lib/product-slug");
  const slugs = buildSlugMap(out.products ?? []);
  const products = applyAssignments(mapped, categories.map((c) => c.id), assigned).map((p) => ({
    ...p,
    slug: slugs.get(p.id) ?? p.id,
  }));
  const heroItems = products.slice(0, 6).map((p) => ({ id: p.id, name: p.name, image_url: p.image_url ?? null }));
  return { ok: true as const, error: null, categories, products, heroItems };
});

export const getStoreProduct = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().min(1), resolve: z.boolean().optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    // `resolve` accepts a slug or id and reports the canonical slug (page loader only).
    let id = data.id;
    let slug: string | null = null;
    if (data.resolve) {
      const { buildSlugMap } = await import("@/lib/product-slug");
      const list = await listQorixProducts();
      const slugs = buildSlugMap(list.ok ? (list.products ?? []) : []);
      if (!slugs.has(id)) {
        for (const [pid, s] of slugs) if (s === id) { id = pid; break; }
      }
      slug = slugs.get(id) ?? null;
    }
    const [out, layer] = await Promise.all([getQorixProduct(id), loadLayer()]);
    if (!out.ok || !out.product) {
      throw new Error(out.error ?? "Product not found.");
    }
    const o = layer.overrides.get(id);
    if (o?.hidden) throw new Error("Product not found.");
    const bulk_tiers = await loadBulkTiers(id);
    let bdt_rate = 130;
    if (data.resolve) {
      try {
        const { data: r } = await publicDb().from("bot_settings").select("value").eq("key", "bdt_rate").maybeSingle();
        bdt_rate = Number(r?.value || 130) || 130;
      } catch {
        // keep default rate
      }
    }
    return { ...applyOverride(mapProduct(out.product, layer.margin), layer, o), bulk_tiers, slug: slug ?? id, bdt_rate };
  });

const PAY_KEYS = [
  "binance_pay",
  "usdt_bep20",
  "usdt_trc20",
  "binance_status",
  "binance_enable_payid",
  "binance_enable_crypto",
  "eps_enabled",
  "eps_username",
  "eps_merchant_id",
  "eps_store_id",
  "pay_instructions",
  "support_contact",
  "quickcash_checkout_banner",
];

function on(v: string | undefined, fallback = true) {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return fallback;
  return s === "1" || s === "on" || s === "true" || s === "yes";
}

export const getStorePayInfo = createServerFn({ method: "GET" }).handler(async () => {
  const cfg: Record<string, string> = {};
  try {
    const { data } = await publicDb().from("bot_settings").select("key, value").in("key", PAY_KEYS);
    for (const r of data ?? []) cfg[r.key] = (r.value ?? "").toString();
  } catch {
    /* fall back to env below */
  }

  const binanceActive = (cfg["binance_status"] ?? "active") !== "inactive";
  return {
    binance_pay_id: cfg["binance_pay"] || process.env["BINANCE_PAY_ID"] || "",
    usdt_bep20_address: cfg["usdt_bep20"] || process.env["USDT_BEP20_ADDRESS"] || "",
    usdt_trc20_address: cfg["usdt_trc20"] || process.env["USDT_TRC20_ADDRESS"] || "",
    support_contact: cfg["support_contact"] || process.env["SUPPORT_CONTACT"] || "",
    instructions: cfg["pay_instructions"] || "",
    binance_pay_enabled: binanceActive && on(cfg["binance_enable_payid"]),
    crypto_enabled: binanceActive && on(cfg["binance_enable_crypto"]),
    eps_enabled: await epsReady(),
    paykori_enabled: await paykoriReady(),
    zinipay_enabled: await zinipayReady(),
    oxapay_enabled: await oxapayReady(),
    quickcash_enabled: await quickcashReady(),
    quickcash_checkout_banner: cfg["quickcash_checkout_banner"] || "",
  };
});

/**
 * EPS readiness is decided server-side: the credential keys are hidden from the
 * anon policy, so we read them with the admin client and only return a boolean.
 */
async function paykoriReady(): Promise<boolean> {
  try {
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { paykoriConfig } = await import("@/lib/paykori.server");
    return paykoriConfig(await loadPaymentSettings()).enabled;
  } catch {
    return false;
  }
}

async function zinipayReady(): Promise<boolean> {
  try {
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { zinipayConfig } = await import("@/lib/zinipay.server");
    return zinipayConfig(await loadPaymentSettings()).enabled;
  } catch { return false; }
}

async function quickcashReady(): Promise<boolean> {
  try {
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { quickcashConfig } = await import("@/lib/quickcash.server");
    return quickcashConfig(await loadPaymentSettings()).enabled;
  } catch { return false; }
}

async function oxapayReady(): Promise<boolean> {
  try {
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { oxapayConfig } = await import("@/lib/oxapay.server");
    return oxapayConfig(await loadPaymentSettings()).enabled;
  } catch { return false; }
}

async function epsReady(): Promise<boolean> {
  try {
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const s = await loadPaymentSettings();
    if (!on(s["eps_enabled"], false)) return false;
    return !!(
      (s["eps_username"] || process.env["EPS_USERNAME"]) &&
      (s["eps_merchant_id"] || process.env["EPS_MERCHANT_ID"]) &&
      (s["eps_store_id"] || process.env["EPS_STORE_ID"])
    );
  } catch {
    return false;
  }
}


/* ─── coupons ─────────────────────────────────────────────── */

type CouponResult = { code: string; discount: number; label: string } | { error: string };

/**
 * Look a coupon up and work out the discount for one subtotal. Runs with the
 * admin client so coupon codes are never readable from the browser.
 */
async function resolveCoupon(rawCode: string, productId: string, subtotal: number, quantity: number): Promise<CouponResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { error: "Enter a coupon code." };

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("coupons").select("*").eq("code", code).maybeSingle();
  const c = data as unknown as {
    code: string;
    discount_type: string;
    discount_value: number;
    min_total: number;
    max_uses: number | null;
    used_count: number;
    product_id: string | null;
    active: boolean;
    expires_at: string | null;
  } | null;

  if (!c || !c.active) return { error: "This coupon code is not valid." };
  if (c.expires_at && new Date(c.expires_at).getTime() < Date.now()) return { error: "This coupon has expired." };
  if (c.max_uses != null && Number(c.used_count) >= Number(c.max_uses)) {
    return { error: "This coupon has reached its usage limit." };
  }
  if (c.product_id && c.product_id !== productId) return { error: "This coupon is not valid for this product." };
  if (Number(c.min_total) > subtotal) {
    return { error: `This coupon needs a minimum order of $${Number(c.min_total).toFixed(2)}.` };
  }

  const discount = couponDiscount(c.discount_type, Number(c.discount_value), subtotal, quantity, !!c.product_id);
  if (discount <= 0) return { error: "This coupon gives no discount on this order." };

  const label = c.discount_type === "percent"
    ? `${Number(c.discount_value)}% off`
    : c.product_id
      ? `$${Number(c.discount_value).toFixed(2)} off per piece`
      : `$${Number(c.discount_value).toFixed(2)} off`;
  return { code: c.code, discount, label };
}

/** Checkout coupon check — returns only the resulting discount, never coupon data. */
export const checkCoupon = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        code: z.string().min(1).max(40),
        product_id: z.string().min(1),
        quantity: z.number().int().min(1).max(10000).default(1),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const [productOut, layer] = await Promise.all([getQorixProduct(data.product_id), loadLayer()]);
    if (!productOut.ok || !productOut.product) {
      return { ok: false as const, error: "Product not found.", discount: 0, total: 0, code: null, label: null };
    }
    const product = applyOverride(
      mapProduct(productOut.product, layer.margin),
      layer,
      layer.overrides.get(data.product_id),
    );
    const subtotal = Math.round(product.price * data.quantity * 100) / 100;
    const tiers = await loadBulkTiers(data.product_id);
    if (bulkDiscount(tiers, data.quantity, product.price) > 0) {
      return { ok: false as const, error: BULK_COUPON_ERROR, discount: 0, total: subtotal, code: null, label: null };
    }
    const res = await resolveCoupon(data.code, data.product_id, subtotal, data.quantity);
    if ("error" in res) {
      return { ok: false as const, error: res.error, discount: 0, total: subtotal, code: null, label: null };
    }
    return {
      ok: true as const,
      error: null,
      discount: res.discount,
      total: Math.round((subtotal - res.discount) * 100) / 100,
      code: res.code,
      label: res.label,
    };
  });

/* ─── order creation ──────────────────────────────────────── */

const orderInput = z.object({
  product_id: z.string().min(1),
  quantity: z.number().int().min(1).max(10000).default(1),
  customer_name: z.string().min(1).max(120),
  customer_email: z.string().email(),
  /** Optional WhatsApp number collected by the step-by-step checkout. */
  whatsapp: z.string().max(40).optional(),
  /** Optional discount code entered at checkout. */
  coupon_code: z.string().max(40).optional(),
});

async function priceAndCreateOrder(
  data: z.infer<typeof orderInput> & { payment_method: string; txid: string; group_id?: string },
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const [productOut, layer] = await Promise.all([
    getQorixProduct(data.product_id),
    loadLayer(),
  ]);
  if (!productOut.ok || !productOut.product) {
    throw new Error(productOut.error ?? "Product not found.");
  }
  const product = applyOverride(
    mapProduct(productOut.product, layer.margin),
    layer,
    layer.overrides.get(data.product_id),
  );
  if (data.product_id.startsWith("inhouse:") && (product.stock ?? 0) < data.quantity) {
    throw new Error("Not enough stock available. Please reduce the quantity or try again after restock.");
  }
  const unitPrice = product.price;
  const subtotal = Math.round(unitPrice * data.quantity * 100) / 100;

  // The discount is always recalculated here — never trusted from the browser.
  let discount = 0;
  let couponCode: string | null = null;
  // Bulk discount applies to single-product checkout only (cart totals stay as shown).
  const bulk = data.group_id ? 0 : bulkDiscount(await loadBulkTiers(data.product_id), data.quantity, unitPrice);
  if (bulk > 0) {
    discount = bulk;
  } else if (data.coupon_code?.trim()) {
    const res = await resolveCoupon(data.coupon_code, data.product_id, subtotal, data.quantity);
    if (!("error" in res)) {
      discount = res.discount;
      couponCode = res.code;
    }
  }

  const total = Math.round((subtotal - discount) * 100) / 100;
  const orderNo = generateOrderNo();

  const { normalizePhone } = await import("@/lib/phone");
  const phone = data.whatsapp?.trim() ? normalizePhone(data.whatsapp) : "";
  {
    const { banKeys } = await import("@/lib/ban");
    const keys = banKeys(data.customer_email, phone);
    const values = keys.map((k) => k.value);
    if (values.length) {
      const { data: hits } = await supabaseAdmin
        .from("banned_customers" as never)
        .select("kind, value")
        .in("value", values);
      const hit = ((hits ?? []) as { kind: string; value: string }[]).some((h) =>
        keys.some((k) => k.kind === h.kind && k.value === h.value),
      );
      if (hit) throw new Error("This account has been blocked from placing orders. Please contact support.");
    }
  }
  const orderRow = {
    order_no: orderNo,
    product_id: data.product_id,
    product_name: product.name,
    quantity: data.quantity,
    unit_price: unitPrice,
    // Supplier detail price is the raw purchase cost; in-house cost is captured by the DB trigger.
    unit_cost_usd: data.product_id.startsWith("inhouse:") ? null : Number(productOut.product.price),
    total,
    status: "pending",
    customer_name: data.customer_name,
    customer_email: data.customer_email,
    // Dedicated column so later note updates (gateway errors, settlement) never erase it.
    customer_phone: phone || null,
    payment_method: data.payment_method,
    txid: data.txid,
    qorix_order_id: null,
    delivered_content: null,
    coupon_code: couponCode,
    discount,
    notes: [phone ? `WhatsApp: ${phone}` : "", data.group_id ? `CART:${data.group_id}` : ""]
      .filter(Boolean)
      .join(" | ") || null,
  };
  const { error: insertErr } = await supabaseAdmin.from("orders").insert(orderRow);
  if (insertErr) {
    console.error("insert order failed", insertErr);
    throw new Error("Could not create order. Please try again.");
  }

  // Coupon uses are counted when the order is paid (see claimPayment / EPS settle).

  const { sendNewOrderEmails } = await import("@/lib/email/notify.server");
  await sendNewOrderEmails({
    orderNo,
    productId: data.product_id,
    productName: product.name,
    quantity: data.quantity,
    unitPrice: unitPrice,
    discount,
    couponCode: couponCode ?? "",
    total,
    customerName: data.customer_name,
    customerEmail: data.customer_email,
    paymentMethod: data.payment_method,
    txid: data.txid,
    note: data.whatsapp?.trim() ? `WhatsApp: ${data.whatsapp.trim()}` : "",
  });

  return { orderNo, product, total, supabaseAdmin };
}

/** Start an EPS (card / bKash / Nagad / Rocket) hosted checkout for one product. */
export const startEpsCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderInput.parse(input))
  .handler(async ({ data }) => {
    const { epsConfig, initializePayment, usdToBdt, newMerchantTransactionId } = await import("@/lib/eps.server");
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const cfg = epsConfig(await loadPaymentSettings());
    if (!cfg.enabled) {
      return { ok: false as const, error: "Online payment is not enabled yet.", url: null, order_no: null };
    }

    const merchantTransactionId = newMerchantTransactionId();

    const { orderNo, product, total, supabaseAdmin } = await priceAndCreateOrder({
      ...data,
      payment_method: "eps",
      txid: merchantTransactionId,
    });

    const { siteBaseUrl } = await import("@/lib/email/resend.server");
    const base = siteBaseUrl();
    const query = `order=${encodeURIComponent(orderNo)}&email=${encodeURIComponent(data.customer_email)}&mtx=${encodeURIComponent(merchantTransactionId)}`;

    const created = await initializePayment(cfg, {
      orderNo,
      merchantTransactionId,
      amountBdt: usdToBdt(total, cfg.rate),
      successUrl: `${base}/api/public/eps/return?${query}`,
      failUrl: `${base}/api/public/eps/return?${query}&fail=1`,
      cancelUrl: `${base}/api/public/eps/return?${query}&cancel=1`,
      customerName: data.customer_name,
      customerEmail: data.customer_email,
      customerPhone: data.whatsapp,
      productName: product.name,
      noOfItem: data.quantity,
    });

    if (!created.ok) {
      await supabaseAdmin.from("orders").update({ notes: created.error }).eq("order_no", orderNo);
      return { ok: false as const, error: created.error, url: null, order_no: orderNo };
    }

    return { ok: true as const, error: null, url: created.url, order_no: orderNo };
  });

/** Start a Pay Kori (bKash / Nagad) hosted checkout for one product. */
export const startPaykoriCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderInput.parse(input))
  .handler(async ({ data }) => {
    const { paykoriConfig, createPayment } = await import("@/lib/paykori.server");
    const { usdToBdt } = await import("@/lib/eps.server");
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const cfg = paykoriConfig(await loadPaymentSettings());
    if (!cfg.enabled) return { ok: false as const, error: "Online payment is not enabled yet.", url: null, order_no: null };

    const ref = `PKO-${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const { orderNo, total, supabaseAdmin } = await priceAndCreateOrder({ ...data, payment_method: "paykori", txid: ref });
    const { siteBaseUrl } = await import("@/lib/email/resend.server");
    const q = `order=${encodeURIComponent(orderNo)}&email=${encodeURIComponent(data.customer_email)}`;
    const created = await createPayment(cfg, {
      amountBdt: usdToBdt(total, cfg.rate),
      successUrl: `${siteBaseUrl()}/api/public/paykori/return?${q}`,
      cancelUrl: `${siteBaseUrl()}/api/public/paykori/return?${q}&cancel=1`,
      email: data.customer_email,
      ...(data.whatsapp ? { phone: data.whatsapp } : {}),
      name: data.customer_name,
      orderNo,
    });
    if (!created.ok) {
      await supabaseAdmin.from("orders").update({ notes: created.error }).eq("order_no", orderNo);
      return { ok: false as const, error: created.error, url: null, order_no: orderNo };
    }
    return { ok: true as const, error: null, url: created.url, order_no: orderNo };
  });

/* ─── cart checkout (several products, one payment) ───────── */

export const startZinipayCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderInput.parse(input))
  .handler(async ({ data }) => {
    const { zinipayConfig, createInvoice } = await import("@/lib/zinipay.server");
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { usdToBdt } = await import("@/lib/eps.server");
    const cfg = zinipayConfig(await loadPaymentSettings());
    if (!cfg.enabled) return { ok: false as const, error: "ZiniPay live checkout is not enabled yet.", url: null, order_no: null };
    const { orderNo, total, supabaseAdmin } = await priceAndCreateOrder({ ...data, payment_method: 'zinipay', txid: `ZPO-${crypto.randomUUID()}` });
    const { siteBaseUrl } = await import("@/lib/email/resend.server");
    const base = siteBaseUrl();
    const query = new URLSearchParams({ order: orderNo, email: data.customer_email });
    const amount = usdToBdt(total, cfg.rate);
    const created = await createInvoice(cfg, { amount, name: data.customer_name, email: data.customer_email, orderNo,
      returnUrl: `${base}/api/public/zinipay/return?${query}`, cancelUrl: `${base}/api/public/zinipay/return?${query}&cancel=1`, webhookUrl: `${base}/api/public/zinipay/webhook` });
    if (!created.ok) {
      await supabaseAdmin.from('orders').update({ notes: created.error, status: 'failed' }).eq('order_no', orderNo);
      return { ok: false as const, error: created.error, url: null, order_no: orderNo };
    }
    const { data: saved, error } = await supabaseAdmin.from('orders').update({ txid: `ZPI-${created.invoiceId}`, notes: `ZINI_BDT:${amount.toFixed(2)}${data.whatsapp ? ` | WhatsApp: ${data.whatsapp}` : ''}` }).eq('order_no', orderNo).eq('status', 'pending').select('id');
    if (error || !saved?.length) return { ok: false as const, error: 'Could not save the invoice. Do not pay; please try again.', url: null, order_no: orderNo };
    return { ok: true as const, error: null, url: created.url, order_no: orderNo };
  });

export const startQuickCashCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderInput.parse(input))
  .handler(async ({ data }) => {
    const { quickcashConfig, createQuickCashPayment } = await import("@/lib/quickcash.server");
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { usdToBdt } = await import("@/lib/eps.server");
    const cfg = quickcashConfig(await loadPaymentSettings());
    if (!cfg.enabled) return { ok: false as const, error: "QuickCash checkout is not enabled yet.", url: null, order_no: null };
    const { orderNo, total, supabaseAdmin } = await priceAndCreateOrder({ ...data, payment_method: "quickcash", txid: `QCO-${crypto.randomUUID()}` });
    const { siteBaseUrl } = await import("@/lib/email/resend.server");
    const base = siteBaseUrl();
    const query = new URLSearchParams({ order: orderNo, email: data.customer_email });
    const amount = Math.round(usdToBdt(total, cfg.rate) * 100) / 100;
    const created = await createQuickCashPayment(cfg, { amount, orderNo, name: data.customer_name, email: data.customer_email, phone: data.whatsapp,
      returnUrl: `${base}/api/public/quickcash/return?${query}`, callbackUrl: `${base}/api/public/quickcash/webhook` });
    if (!created.ok) {
      await supabaseAdmin.from("orders").update({ notes: created.error, status: "failed" }).eq("order_no", orderNo);
      return { ok: false as const, error: created.error, url: null, order_no: orderNo };
    }
    const { data: saved, error } = await supabaseAdmin.from("orders").update({ txid: `QCI-${created.invoiceId}`, notes: `QC_BDT:${amount.toFixed(2)}${data.whatsapp ? ` | WhatsApp: ${data.whatsapp}` : ""}` }).eq("order_no", orderNo).eq("status", "pending").select("id");
    if (error || !saved?.length) return { ok: false as const, error: "Could not save the invoice. Do not pay; please try again.", url: null, order_no: orderNo };
    return { ok: true as const, error: null, url: created.url, order_no: orderNo };
  });

export const startOxapayCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderInput.parse(input))
  .handler(async ({ data }) => {
    const { oxapayConfig, createOxaInvoice } = await import("@/lib/oxapay.server");
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const cfg = oxapayConfig(await loadPaymentSettings());
    if (!cfg.enabled) return { ok: false as const, error: "OxaPay checkout is not enabled yet.", url: null, order_no: null };
    const { orderNo, total, product, supabaseAdmin } = await priceAndCreateOrder({ ...data, payment_method: "oxapay", txid: `OXO-${crypto.randomUUID()}` });
    const { siteBaseUrl } = await import("@/lib/email/resend.server");
    const base = siteBaseUrl();
    const query = new URLSearchParams({ order: orderNo, email: data.customer_email });
    const amountUsd = Math.round(total * 100) / 100;
    const created = await createOxaInvoice(cfg, { amountUsd, email: data.customer_email, orderNo, description: `${orderNo} — ${product.name}`,
      returnUrl: `${base}/api/public/oxapay/return?${query}`, callbackUrl: `${base}/api/public/oxapay/webhook` });
    if (!created.ok) {
      await supabaseAdmin.from("orders").update({ notes: created.error, status: "failed" }).eq("order_no", orderNo);
      return { ok: false as const, error: created.error, url: null, order_no: orderNo };
    }
    const { data: saved, error } = await supabaseAdmin.from("orders").update({ txid: `OXA-${created.trackId}`, notes: `OXA_USD:${amountUsd.toFixed(2)}${data.whatsapp ? ` | WhatsApp: ${data.whatsapp}` : ""}` }).eq("order_no", orderNo).eq("status", "pending").select("id");
    if (error || !saved?.length) return { ok: false as const, error: "Could not save the invoice. Do not pay; please try again.", url: null, order_no: orderNo };
    return { ok: true as const, error: null, url: created.url, order_no: orderNo };
  });

const cartInput = z.object({
  items: z
    .array(z.object({ product_id: z.string().min(1), quantity: z.number().int().min(1).max(10000) }))
    .min(1)
    .max(10),
  customer_name: z.string().min(1).max(120),
  customer_email: z.string().email(),
  whatsapp: z.string().max(40).optional(),
  coupon_code: z.string().max(40).optional(),
});

/** Start one EPS payment that covers every product in the cart. */
export const startEpsCartCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => cartInput.parse(input))
  .handler(async ({ data }) => {
    const { epsConfig, initializePayment, usdToBdt, newMerchantTransactionId } = await import("@/lib/eps.server");
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const cfg = epsConfig(await loadPaymentSettings());
    if (!cfg.enabled) {
      return { ok: false as const, error: "Online payment is not enabled yet.", url: null, order_no: null };
    }

    const merchantTransactionId = newMerchantTransactionId();
    const groupId = merchantTransactionId;

    // Orders are created one after another, in cart order.
    let primaryOrderNo = "";
    let primaryName = "";
    let cartTotal = 0;
    let count = 0;
    for (const item of data.items) {
      const created = await priceAndCreateOrder({
        product_id: item.product_id,
        quantity: item.quantity,
        customer_name: data.customer_name,
        customer_email: data.customer_email,
        ...(data.whatsapp ? { whatsapp: data.whatsapp } : {}),
        ...(data.coupon_code ? { coupon_code: data.coupon_code } : {}),
        payment_method: "eps",
        txid: primaryOrderNo ? `${merchantTransactionId}-${count + 1}` : merchantTransactionId,
        group_id: groupId,
      });
      if (!primaryOrderNo) {
        primaryOrderNo = created.orderNo;
        primaryName = created.product.name;
      }
      cartTotal = Math.round((cartTotal + created.total) * 100) / 100;
      count += item.quantity;
    }

    const { siteBaseUrl } = await import("@/lib/email/resend.server");
    const base = siteBaseUrl();
    const query = `order=${encodeURIComponent(primaryOrderNo)}&email=${encodeURIComponent(data.customer_email)}&mtx=${encodeURIComponent(merchantTransactionId)}`;

    const created = await initializePayment(cfg, {
      orderNo: primaryOrderNo,
      merchantTransactionId,
      amountBdt: usdToBdt(cartTotal, cfg.rate),
      successUrl: `${base}/api/public/eps/return?${query}`,
      failUrl: `${base}/api/public/eps/return?${query}&fail=1`,
      cancelUrl: `${base}/api/public/eps/return?${query}&cancel=1`,
      customerName: data.customer_name,
      customerEmail: data.customer_email,
      ...(data.whatsapp ? { customerPhone: data.whatsapp } : {}),
      productName: data.items.length > 1 ? `${primaryName} + ${data.items.length - 1} more` : primaryName,
      noOfItem: count,
    });

    if (!created.ok) {
      return { ok: false as const, error: created.error, url: null, order_no: primaryOrderNo };
    }

    return { ok: true as const, error: null, url: created.url, order_no: primaryOrderNo };
  });

/**
 * Cart checkout paid with crypto / manual transfer: the single transaction is
 * verified against the full cart total, then every product is delivered in
 * turn, in the order it was added to the cart.
 */
export const placeCartOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    cartInput.extend({ payment_method: z.string().min(1), txid: z.string().min(1).max(200) }).parse(input),
  )
  .handler(async ({ data }) => {
    const groupId = `C${Date.now().toString(36).toUpperCase()}`;
    const created: { orderNo: string; productId: string; name: string; qty: number; total: number }[] = [];
    let cartTotal = 0;
    let supabaseAdmin: Awaited<ReturnType<typeof priceAndCreateOrder>>["supabaseAdmin"] | null = null;

    for (const [index, item] of data.items.entries()) {
      const row = await priceAndCreateOrder({
        product_id: item.product_id,
        quantity: item.quantity,
        customer_name: data.customer_name,
        customer_email: data.customer_email,
        ...(data.whatsapp ? { whatsapp: data.whatsapp } : {}),
        ...(data.coupon_code ? { coupon_code: data.coupon_code } : {}),
        payment_method: data.payment_method,
        txid: index === 0 ? data.txid : `${data.txid}-${index + 1}`,
        group_id: groupId,
      });
      supabaseAdmin = row.supabaseAdmin;
      cartTotal = Math.round((cartTotal + row.total) * 100) / 100;
      created.push({
        orderNo: row.orderNo,
        productId: item.product_id,
        name: row.product.name,
        qty: item.quantity,
        total: row.total,
      });
    }

    const first = created[0]!;
    const verified = await verifyAnyPayment({
      method: data.payment_method,
      txid: data.txid,
      expectedUsd: cartTotal,
      orderNo: first.orderNo,
      isTxUsed: async (tx) => {
        const { data: rows } = await supabaseAdmin!
          .from("orders")
          .select("id")
          .not("notes", "like", `%CART:${groupId}%`)
          .or(`txid.eq.${tx},qorix_order_id.eq.${tx}`)
          .limit(1);
        return Array.isArray(rows) && rows.length > 0;
      },
    });

    if (!verified.ok) {
      return {
        ok: false as const,
        error: verified.error ?? "Payment verification pending. Track your orders to see updates.",
        order_nos: created.map((c) => c.orderNo),
      };
    }

    const { claimPayment } = await import("@/lib/payments/verify.server");
    const claimed: boolean[] = [];
    for (const [index, c] of created.entries()) {
      claimed.push(await claimPayment(c.orderNo, index === 0 ? verified.txId : `${verified.txId}-${index + 1}`));
    }
    if (!claimed[0]) {
      return {
        ok: false as const,
        error: "This payment was already used for another order.",
        order_nos: created.map((c) => c.orderNo),
      };
    }

    const { fulfilPaidOrder } = await import("@/lib/payments/fulfil.server");
    const failed: string[] = [];
    for (const [index, c] of created.entries()) {
      if (!claimed[index]) {
        failed.push(c.orderNo);
        continue;
      }
      const done = await fulfilPaidOrder({
        order_no: c.orderNo,
        product_id: c.productId,
        product_name: c.name,
        quantity: c.qty,
        total: c.total,
        status: "paid",
        customer_name: data.customer_name,
        customer_email: data.customer_email,
        payment_method: data.payment_method,
        txid: index === 0 ? verified.txId : `${verified.txId}-${index + 1}`,
      });
      if (!done.ok) failed.push(c.orderNo);
    }

    if (failed.length) {
      return {
        ok: false as const,
        error: `Payment verified. ${failed.length} item(s) will be delivered manually by support.`,
        order_nos: created.map((c) => c.orderNo),
      };
    }

    return { ok: true as const, error: null, order_nos: created.map((c) => c.orderNo) };
  });


export const placeWebsiteOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    orderInput
      .extend({ payment_method: z.string().min(1), txid: z.string().max(200).optional().default("") })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { orderNo, product, total, supabaseAdmin } = await priceAndCreateOrder(data);

    // TXID is optional: crypto payments auto-confirm via API/blockchain later.
    // Without a TXID the order stays pending for auto/manual verification.
    if (!data.txid.trim()) {
      return { ok: true as const, error: null, order_no: orderNo };
    }

    const verified = await verifyAnyPayment({
      method: data.payment_method,
      txid: data.txid,
      expectedUsd: total,
      orderNo,
      isTxUsed: async (tx) => {
        const { data: txRows } = await supabaseAdmin
          .from("orders")
          .select("id")
          .neq("order_no", orderNo)
          .eq("txid", tx)
          .limit(1);
        if (Array.isArray(txRows) && txRows.length > 0) return true;
        const { data: supplierRows } = await supabaseAdmin
          .from("orders")
          .select("id")
          .neq("order_no", orderNo)
          .eq("qorix_order_id", tx)
          .limit(1);
        return Array.isArray(supplierRows) && supplierRows.length > 0;
      },
    });

    if (!verified.ok) {
      return { ok: false as const, error: verified.error ?? "Payment verification pending. Track your order to see updates.", order_no: orderNo };
    }

    const { claimPayment } = await import("@/lib/payments/verify.server");
    if (!(await claimPayment(orderNo, verified.txId))) {
      return { ok: false as const, error: "This payment was already used for another order.", order_no: orderNo };
    }

    const { fulfilPaidOrder } = await import("@/lib/payments/fulfil.server");
    const done = await fulfilPaidOrder({
      order_no: orderNo,
      product_id: data.product_id,
      product_name: product.name,
      quantity: data.quantity,
      total,
      status: "paid",
      customer_name: data.customer_name,
      customer_email: data.customer_email,
      payment_method: data.payment_method,
      txid: verified.txId,
    });

    if (!done.ok) {
      return { ok: false as const, error: (done as { error?: string }).error ?? "Payment verified, but delivery failed. Support will fulfill manually.", order_no: orderNo };
    }

    return { ok: true as const, error: null, order_no: orderNo };
  });

export const getOrderConfirmation = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ order_no: z.string().min(1), email: z.string().email() }).parse(input),
  )
  .handler(async ({ data }) => {
    // Throttle guessing: a real customer opens their order a few times, not 20x/min.
    const { allow, callerKey } = await import("@/lib/rate-limit.server");
    if (!allow(callerKey("order-lookup"), 20, 60_000)) {
      return {
        ok: false as const,
        error: "Too many attempts. Please wait a minute and try again.",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        order: null as any,
      };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { expireStaleOrders } = await import("@/lib/orders-expiry.server");
    await expireStaleOrders(data.order_no);
    const { data: rows, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("order_no", data.order_no)
      .eq("customer_email", data.email)
      .limit(1)
      .single();
    if (error || !rows) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { ok: false as const, error: "Order not found.", order: null as any };
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const order = rows as any;

    if (order.status === "pending" && String(order.txid ?? "")) {
      const verified = await verifyAnyPayment({
        method: String(order.payment_method ?? ""),
        txid: String(order.txid ?? ""),
        expectedUsd: Number(order.total),
        orderNo: data.order_no,
        isTxUsed: async (tx) => {
          const { data: used } = await supabaseAdmin
            .from("orders")
            .select("id")
            .neq("order_no", data.order_no)
            .or(`txid.eq.${tx},qorix_order_id.eq.${tx}`)
            .limit(1);
          return Array.isArray(used) && used.length > 0;
        },
      });

      const { claimPayment } = await import("@/lib/payments/verify.server");
      if (verified.ok && (await claimPayment(String(order.order_no), verified.txId))) {
        order.txid = verified.txId;
        const { fulfilPaidOrder } = await import("@/lib/payments/fulfil.server");
        const done = await fulfilPaidOrder({
          order_no: String(order.order_no),
          product_id: String(order.product_id),
          product_name: String(order.product_name),
          quantity: Number(order.quantity),
          total: Number(order.total),
          status: "paid",
          customer_name: order.customer_name ?? null,
          customer_email: order.customer_email ?? null,
          payment_method: order.payment_method ?? null,
          txid: order.txid ?? null,
        });
        order.status = done.status;
        if (done.items) order.delivered_content = done.items;
      }
    }

    // A paid order whose delivery was interrupted is resumed when the customer looks at it.
    if (order.status === "paid" && order.fulfil_status !== "completed") {
      const { recoverStuckPaidOrders } = await import("@/lib/payments/fulfil.server");
      const res = await recoverStuckPaidOrders({ orderNo: String(order.order_no), limit: 1 }).catch(() => []);
      if (res[0]?.status === "completed") {
        const { data: fresh } = await supabaseAdmin.from("orders").select("*").eq("order_no", data.order_no).maybeSingle();
        if (fresh) Object.assign(order, fresh);
      }
    }

    // Optional per-product setup guide video, shown under the delivered items.
    try {
      const { data: ov } = await supabaseAdmin
        .from("product_overrides")
        .select("guide_video_url")
        .eq("product_id", String(order.product_id))
        .maybeSingle();
      order.guide_video_url = (ov?.guide_video_url ?? "").toString().trim() || null;
    } catch {
      order.guide_video_url = null;
    }

    return { ok: true as const, error: null, order };
  });

/**
 * Public "live orders" ticker for the storefront footer.
 * Privacy: emails are masked server-side and no order number, transaction id,
 * customer name, amount or delivered content ever leaves the server.
 */
function maskEmail(raw: string | null | undefined) {
  const email = String(raw ?? "").trim();
  const at = email.indexOf("@");
  if (at < 1) return "g***@gmail.com";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  return `${local.slice(0, 2)}***@${domain}`;
}

export type LiveOrderItem = {
  id: string;
  email: string;
  product: string;
  quantity: number;
  created_at: string;
  image_url: string | null;
  state: "done" | "processing" | "timeout" | "failed";
};

export const listLiveOrders = createServerFn({ method: "GET" }).handler(async () => {
  try {
    return await loadLiveOrders();
  } catch (e) {
    // A brief network or restart hiccup must never blank the home page.
    console.error("[live-orders] load failed:", e);
    return { items: [] as LiveOrderItem[] };
  }
});

async function loadLiveOrders() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("id, customer_email, product_id, product_name, quantity, status, fulfil_status, created_at")
    .order("created_at", { ascending: false })
    .limit(12);
  if (error || !data) return { items: [] as LiveOrderItem[] };

  /* product logos: admin override image first, else the supplier image */
  const ids = Array.from(new Set(data.map((o) => String(o.product_id ?? "")).filter(Boolean)));
  const images = new Map<string, string | null>();
  try {
    const { data: ov } = await supabaseAdmin.from("product_overrides").select("product_id, image_url").in("product_id", ids);
    for (const r of ov ?? []) if (r.image_url) images.set(String(r.product_id), String(r.image_url));
    const missing = ids.filter((id) => !images.has(id) && !liveImageCache.has(id));
    if (missing.length) {
      const { getCatalogueProduct: getQorixProduct } = await import("@/lib/catalogue.server");
      await Promise.all(
        missing.map(async (id) => {
          try {
            const res = (await getQorixProduct(id)) as { product?: { image_url?: string | null } } | null;
            liveImageCache.set(id, res?.product?.image_url ?? null);
          } catch {
            /* ignore */
          }
        }),
      );
    }
    for (const id of ids) if (!images.has(id)) images.set(id, liveImageCache.get(id) ?? null);
    /* product removed/renamed upstream → match the current catalogue by name */
    if (data.some((o) => !images.get(String(o.product_id ?? "")))) {
      const byName = await liveNameImages();
      for (const o of data) {
        const id = String(o.product_id ?? "");
        if (images.get(id)) continue;
        const key = normName(String(o.product_name ?? ""));
        const hit = byName.get(key) ?? [...byName.entries()].find(([n]) => n && (n.includes(key) || key.includes(n)))?.[1];
        if (hit) images.set(id, hit);
      }
    }
  } catch {
    /* logos are optional */
  }

  const items: LiveOrderItem[] = data.map((o) => {
    const status = String(o.status).toLowerCase();
    const fulfil = String((o as any).fulfil_status ?? "").toLowerCase();
    const age = Date.now() - new Date(String(o.created_at)).getTime();
    let state: LiveOrderItem["state"];
    if (["delivered", "completed"].includes(status)) state = "done";
    else if (status === "paid")
      state = ["delivered", "completed", "success", "done"].includes(fulfil) ? "done" : fulfil === "failed" ? "failed" : "processing";
    else if (["failed", "cancelled", "canceled", "refunded"].includes(status)) state = "failed";
    else if (status === "expired") state = "timeout";
    else state = age < 30 * 60 * 1000 ? "processing" : "timeout";
    return {
      id: String(o.id),
      email: maskEmail(o.customer_email),
      product: String(o.product_name ?? ""),
      image_url: images.get(String(o.product_id ?? "")) ?? null,
      quantity: Number(o.quantity ?? 1),
      created_at: String(o.created_at),
      state,
    };
  });
  return { items };
}

const liveImageCache = new Map<string, string | null>();
const normName = (s: string) => s.toLowerCase().replace(/\bai\b/g, "").replace(/[^a-z0-9]/g, "");
let nameImages: { at: number; map: Map<string, string> } | null = null;
async function liveNameImages() {
  if (nameImages && Date.now() - nameImages.at < 10 * 60_000) return nameImages.map;
  const map = new Map<string, string>();
  try {
    const { listCatalogueProducts: listQorixProducts } = await import("@/lib/catalogue.server");
    const out = await listQorixProducts();
    for (const p of out.products) if (p.image_url) map.set(normName(p.name), p.image_url);
  } catch {
    /* ignore */
  }
  nameImages = { at: Date.now(), map };
  return map;
}
