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

export async function qorixFetch(path: string, init: RequestInit = {}): Promise<QorixResult> {
  const base = process.env["QORIX_API"] ?? "https://qorixlab.com/api/public/reseller/v1";
  const key = process.env["QORIX_KEY"];
  if (!key) return { ok: false, error: "QORIX_KEY is not configured on the server." };
  try {
    const res = await fetch(base + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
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
    return {
      ...data,
      ok: typeof data.ok === "boolean" ? data.ok : res.ok,
      ...(error ? { error } : {}),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}

export async function listQorixProducts(input: { search?: string; category_id?: string } = {}) {
  const params = new URLSearchParams({ channel: "website" });
  if (input.search) params.set("search", input.search);
  if (input.category_id) params.set("category_id", input.category_id);
  const out = await qorixFetch(`/products?${params.toString()}`);
  return {
    ok: out.ok === true,
    error: typeof out.error === "string" ? out.error : null,
    categories: (out["categories"] as QorixCategory[] | undefined) ?? [],
    products: (out["products"] as QorixProduct[] | undefined) ?? [],
  };
}

export async function getQorixProduct(id: string) {
  const out = await qorixFetch(`/products/${encodeURIComponent(id)}`);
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
}) {
  const out = await qorixFetch("/orders", {
    method: "POST",
    body: JSON.stringify({
      product_id: input.product_id,
      quantity: input.quantity,
      channel: "website",
      external_ref: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      customer_name: input.customer_name ?? null,
      customer_email: input.customer_email ?? null,
    }),
  });
  if (out.ok !== true) {
    return { ok: false as const, error: (out["error"] as string) ?? "Order failed", order: null };
  }
  return { ok: true as const, error: null, order: out["order"] as QorixOrder };
}
