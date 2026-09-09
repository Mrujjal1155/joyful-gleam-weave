import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getQorixProduct, listQorixProducts } from "@/lib/qorix.server";

export type { QorixCategory, QorixProduct } from "@/lib/qorix.server";

export const MARGIN = 1.5; // 50% margin over your buying price

export const listProducts = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({ search: z.string().optional(), category_id: z.string().optional() })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) =>
    listQorixProducts({
      ...(data.search ? { search: data.search } : {}),
      ...(data.category_id ? { category_id: data.category_id } : {}),
    }),
  );

export const getProduct = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => getQorixProduct(data.id));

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
    const { qorixFetch } = await import("@/lib/qorix.server");
    const out = await qorixFetch("/orders", {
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
    const { qorixFetch } = await import("@/lib/qorix.server");
    const out = await qorixFetch(`/orders/${encodeURIComponent(data.id)}`);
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
