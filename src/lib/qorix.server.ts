/** Plain (non-RPC) QORIX reseller API helpers usable from any server code. */

type QorixResult = Record<string, unknown> & { ok?: boolean; error?: string };

export type QorixProduct = {
  id: string;
  name: string;
  category_id?: string | null;
  category_name?: string | null;
  description?: string | null;
  image_url?: string | null;
  retail_price?: number | null;
  price: number;
  currency?: string;
  delivery_type?: string;
  instant?: boolean;
  stock?: number;
  in_stock?: boolean;
  featured_rank?: number | null;
  sort_order?: number | null;
};

export type QorixCategory = { id: string; name: string; emoji?: string | null };

export const QORIX_KEY_SETTING = "qorix_api_key";

let keyCache: { value: string | undefined; at: number } | null = null;

/** Clears the cached API key so a freshly saved key is used immediately. */
export function clearQorixKeyCache() {
  keyCache = null;
}

function envQorixKey(): string | undefined {
  const value = process.env["QORIX_KEY"] ?? process.env["QORIX_API_KEY"];
  return value?.trim() || undefined;
}

/** Admin-saved key (bot_settings) wins; the Cloudflare secret is the fallback. */
export async function qorixKey(): Promise<string | undefined> {
  if (keyCache && Date.now() - keyCache.at < 30_000) return keyCache.value;
  let saved: string | undefined;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("bot_settings")
      .select("value")
      .eq("key", QORIX_KEY_SETTING)
      .maybeSingle();
    saved = (data?.value ?? "").trim() || undefined;
  } catch {
    saved = undefined;
  }
  const value = saved ?? envQorixKey();
  keyCache = { value, at: Date.now() };
  return value;
}

export function qorixApiBase(): string {
  return process.env["QORIX_API"] ?? "https://qorixlab.com/api/public/reseller/v1";
}

/** Tests a key without saving it. */
export async function verifyQorixKey(key: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch(`${qorixApiBase()}/me`, {
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    });
    if (res.status === 401 || res.status === 403) return { ok: false, message: "This API key was rejected by the supplier." };
    if (!res.ok) return { ok: false, message: `Supplier API returned ${res.status}.` };
    return { ok: true, message: "API key verified." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not reach the supplier API." };
  }
}

export async function qorixFetch(
  path: string,
  init: RequestInit = {},
  opts: { fresh?: boolean; reloadKey?: boolean } = {},
): Promise<QorixResult> {
  const base = qorixApiBase();
  if (opts.reloadKey) clearQorixKeyCache();
  const key = await qorixKey();
  if (!key) {
    console.error("[Qorix] Missing API key (admin setting or QORIX_KEY binding).");
    return { ok: false, error: "The product catalogue is temporarily unavailable (missing API key)." };
  }
  try {
    const url = opts.fresh
      ? base + path + (path.includes("?") ? "&" : "?") + `_ts=${Date.now()}`
      : base + path;
    const res = await fetch(url, {
      ...init,
      ...(opts.fresh ? { cache: "no-store" as RequestCache } : {}),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(opts.fresh ? { "Cache-Control": "no-cache" } : {}),
        ...(init.headers ?? {}),
      },
    });
    const payload: unknown = await res.json().catch(() => ({}));
    const data = payload && typeof payload === "object" ? (payload as QorixResult) : {};
    const error =
      typeof data.error === "string"
        ? data.error
        : res.ok
          ? null
          : `Qorix API request failed (${res.status}).`;
    if (error) console.error(`[Qorix] ${error}`);
    return {
      ...data,
      ok: typeof data.ok === "boolean" ? data.ok : res.ok,
      ...(error ? { error } : {}),
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Network error";
    console.error(`[Qorix] ${message}`);
    return { ok: false, error: message };
  }
}

/**
 * The supplier's list endpoint reports a stale/rounded stock figure, so real
 * stock is taken from each product's own detail endpoint and cached briefly.
 */
const STOCK_TTL_MS = 10_000;
const stockCache = new Map<string, { stock: number; at: number }>();

async function fetchStock(ids: string[]) {
  const CONCURRENCY = 40;
  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    const batch = ids.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (id) => {
        const out = await qorixFetch(`/products/${encodeURIComponent(id)}`, {}, { fresh: true });
        const detail = out["product"] as QorixProduct | undefined;
        if (detail && typeof detail.stock === "number") {
          stockCache.set(id, { stock: detail.stock, at: Date.now() });
        }
      }),
    );
  }
}

async function hydrateStock(products: QorixProduct[], force = false): Promise<QorixProduct[]> {
  const now = Date.now();
  // Products never seen before must be awaited; known-but-stale ones refresh in
  // the background so the page never waits on the supplier.
  const missing = products.filter((p) => !stockCache.has(p.id)).map((p) => p.id);
  const stale = products
    .filter((p) => {
      const hit = stockCache.get(p.id);
      return !!hit && (force || now - hit.at > STOCK_TTL_MS);
    })
    .map((p) => p.id);

  // Stale entries are refreshed before responding so customers always see the
  // supplier's current stock, never an old cached figure.
  const toFetch = [...missing, ...stale];
  if (toFetch.length) await fetchStock(toFetch);

  return products.map((p) => {
    const hit = stockCache.get(p.id);
    if (!hit) return p;
    return { ...p, stock: hit.stock, in_stock: hit.stock > 0 };
  });
}


export async function listQorixProducts(
  input: { search?: string; category_id?: string } = {},
  opts: { fresh?: boolean; reloadKey?: boolean } = {},
) {
  const params = new URLSearchParams({ channel: "website" });
  if (input.search) params.set("search", input.search);
  if (input.category_id) params.set("category_id", input.category_id);
  // Stock changes constantly upstream, so product reads never use a cached copy.
  const out = await qorixFetch(`/products?${params.toString()}`, {}, { ...opts, fresh: true });
  const products = (out["products"] as QorixProduct[] | undefined) ?? [];
  const ok = out.ok === true;
  return {
    ok,
    error: typeof out.error === "string" ? out.error : null,
    categories: (out["categories"] as QorixCategory[] | undefined) ?? [],
    products: ok ? await hydrateStock(products, opts.reloadKey === true) : products,
  };
}


export async function getQorixProduct(id: string) {
  const out = await qorixFetch(`/products/${encodeURIComponent(id)}`, {}, { fresh: true });
  return {
    ok: out.ok === true,
    error: typeof out.error === "string" ? out.error : null,
    product: (out["product"] as QorixProduct | undefined) ?? null,
  };
}

export type QorixOrder = {
  id: string;
  order_no: number;
  product_name: string;
  quantity: number;
  status: string;
  items?: string[];
};

export async function placeQorixOrder(input: {
  product_id: string;
  quantity: number;
  customer_name?: string | null;
  customer_email?: string | null;
  /** Stable per-order reference stored on the order row — never regenerated. */
  external_ref: string;
}) {
  const out = await qorixFetch("/orders", {
    method: "POST",
    body: JSON.stringify({
      product_id: input.product_id,
      quantity: input.quantity,
      channel: "website",
      external_ref: input.external_ref,
      customer_name: input.customer_name ?? null,
      customer_email: input.customer_email ?? null,
    }),
  });
  if (out.ok !== true) {
    return { ok: false as const, error: (out["error"] as string) ?? "Order failed", order: null };
  }
  return { ok: true as const, error: null, order: out["order"] as QorixOrder };
}

export async function getQorixBalance() {
  const out = await qorixFetch("/me");
  const reseller = (out["reseller"] ?? out["data"]) as Record<string, unknown> | undefined;
  const pick = (v: unknown) =>
    typeof v === "number"
      ? v
      : typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))
        ? Number(v)
        : null;
  const raw =
    pick(reseller?.["balance"]) ?? pick(out["balance"]) ?? pick(reseller?.["available"]) ?? pick(out["amount"]);
  return {
    ok: out.ok === true && raw !== null,
    error: typeof out.error === "string" ? out.error : raw === null ? "Balance not available" : null,
    balance: raw,
    currency: String(reseller?.["currency"] ?? out["currency"] ?? out["currency_code"] ?? "USD"),
  };
}

/** Reads the supplier's current copy of an order (by id, or by our external_ref). */
export async function getQorixOrder(input: { id?: string | null; external_ref?: string | null }) {
  if (input.id) {
    const out = await qorixFetch(`/orders/${encodeURIComponent(input.id)}`, {}, { fresh: true });
    if (out.ok === true && out["order"]) return { ok: true as const, error: null, order: out["order"] as QorixOrder };
    if (!input.external_ref) return { ok: false as const, error: (out.error as string) ?? "Supplier order not found", order: null };
  }
  if (input.external_ref) {
    const out = await qorixFetch(`/orders?external_ref=${encodeURIComponent(input.external_ref)}`, {}, { fresh: true });
    const list = (out["orders"] as QorixOrder[] | undefined) ?? [];
    const hit = list.find((o) => (o as { external_ref?: string }).external_ref === input.external_ref);
    if (hit) return { ok: true as const, error: null, order: hit };
    return { ok: false as const, error: (out.error as string) ?? "Supplier order not found", order: null };
  }
  return { ok: false as const, error: "No supplier reference on this order", order: null };
}

/** True only when the supplier actually finished the order and handed over items. */
export function supplierDelivered(order: QorixOrder | null | undefined) {
  if (!order) return false;
  const items = Array.isArray(order.items) ? order.items.filter((i) => String(i ?? "").trim()) : [];
  return items.length > 0 && !/pending|processing|waiting|queued|manual/i.test(String(order.status ?? ""));
}
