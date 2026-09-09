import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const MARGIN = 1.5; // 50% margin over your buying price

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

type QorixResult = Record<string, unknown> & { ok?: boolean; error?: string };

async function qorix(path: string, init: RequestInit = {}): Promise<QorixResult> {
  const base = process.env["QORIX_API"] ?? "https://qorixlab.com/api/public/reseller/v1";
  const key = process.env["QORIX_KEY"];
  if (!key) {
    return { ok: false, error: "QORIX_KEY is not configured on the server." };
  }
  try {
    const res = await fetch(base + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    const json = (await res.json()) as QorixResult;
    return json;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}

export const listProducts = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({ search: z.string().optional(), category_id: z.string().optional() })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const params = new URLSearchParams({ channel: "website" });
    if (data.search) params.set("search", data.search);
    if (data.category_id) params.set("category_id", data.category_id);
    const out = await qorix(`/products?${params.toString()}`);
    return {
      ok: out.ok === true,
      error: typeof out.error === "string" ? out.error : null,
      categories: (out['categories'] as QorixCategory[] | undefined) ?? [],
      products: (out['products'] as QorixProduct[] | undefined) ?? [],
    };
  });

export const getProduct = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const out = await qorix(`/products/${encodeURIComponent(data.id)}`);
    return {
      ok: out.ok === true,
      error: typeof out.error === "string" ? out.error : null,
      product: (out['product'] as QorixProduct | undefined) ?? null,
    };
  });

export const placeOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        product_id: z.string().min(1),
        quantity: z.number().int().min(1).max(10).default(1),
        customer_name: z.string().max(80).optional(),
        customer_email: z.string().email().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const out = await qorix("/orders", {
      method: "POST",
      body: JSON.stringify({
        product_id: data.product_id,
        quantity: data.quantity,
        channel: "website",
        external_ref: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        customer_name: data.customer_name ?? null,
        customer_email: data.customer_email ?? null,
      }),
    });
    if (out.ok !== true) {
      return { ok: false as const, error: (out.error as string) ?? "Order failed", order: null };
    }
    const order = out['order'] as {
      id: string;
      order_no: number;
      product_name: string;
      quantity: number;
      status: string;
      items?: string[];
    };
    return { ok: true as const, error: null, order };
  });

export const getOrder = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const out = await qorix(`/orders/${encodeURIComponent(data.id)}`);
    return {
      ok: out.ok === true,
      error: typeof out.error === "string" ? out.error : null,
      order:
        (out['order'] as {
          id: string;
          order_no: number;
          product_name: string;
          status: string;
          items?: string[];
        } | null) ?? null,
    };
  });
