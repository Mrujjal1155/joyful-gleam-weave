import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { listProducts, getProduct, placeOrder, MARGIN, type QorixProduct, type QorixCategory } from "@/lib/qorix.functions";
import { verifyPayment as verifyAnyPayment } from "@/lib/payments/verify.server";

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
  category_id?: string | null;
  category_ids?: string[];
  details?: { label: string; value: string }[];
  important_note?: string | null;
  quick_guide?: string | null;
};

export type StoreCategory = { id: string; name: string; emoji?: string | null };

function sellingPrice(buyingPrice: number) {
  return Math.round(buyingPrice * MARGIN * 100) / 100;
}

function mapProduct(p: QorixProduct): StoreProduct {
  const buy = Number(p.price ?? 0);
  const sell = sellingPrice(buy);
  const retail = Number(p.retail_price ?? 0);
  const oldPrice = retail > sell ? retail : null;
  const auto = p.instant === true || p.delivery_type === "auto" || p.delivery_type === "instant";
  return {
    id: p.id,
    name: p.name,
    emoji: p.category_emoji ?? null,
    description: p.description ?? null,
    price: sell,
    old_price: oldPrice,
    image_url: p.image_url ?? null,
    delivery_time: auto ? "Instant delivery" : "Manual delivery",
    badge: (p.featured_rank ?? 0) > 0 ? "Featured" : null,
    delivery_type: auto ? "auto" : "manual",
    stock: p.stock ?? 0,
    sold: 0,
    category_id: p.category_id ?? null,
    category_ids: p.category_id ? [p.category_id] : [],
    details: (p as any).details ?? [],
    important_note: (p as any).important_note ?? null,
    quick_guide: (p as any).quick_guide ?? null,
  };
}

function mapCategory(c: QorixCategory): StoreCategory {
  return { id: c.id, name: c.name, emoji: c.emoji ?? null };
}

function generateOrderNo() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "QX-";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export const listStorefront = createServerFn({ method: "GET" }).handler(async () => {
  const out = await listProducts({ data: {} });
  if (!out.ok) {
    return { ok: false as const, error: out.error ?? "Could not load catalogue.", categories: [] as StoreCategory[], products: [] as StoreProduct[], heroItems: [] as any[] };
  }
  const categories = (out.categories ?? []).map(mapCategory);
  const products = (out.products ?? []).map(mapProduct);
  const heroItems = products.slice(0, 6).map((p) => ({ id: p.id, name: p.name, image_url: p.image_url }));
  return { ok: true as const, error: null, categories, products, heroItems };
});

export const getStoreProduct = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const out = await getProduct({ data: { id: data.id } });
    if (!out.ok || !out.product) {
      return { ok: false as const, error: out.error ?? "Product not found.", product: null as StoreProduct | null };
    }
    return { ok: true as const, error: null, product: mapProduct(out.product) };
  });

export const getStorePayInfo = createServerFn({ method: "GET" }).handler(async () => {
  return {
    binance_pay_id: process.env["BINANCE_PAY_ID"] ?? "",
    usdt_bep20_address: process.env["USDT_BEP20_ADDRESS"] ?? "",
    usdt_trc20_address: process.env["USDT_TRC20_ADDRESS"] ?? "",
    bot_username: process.env["TELEGRAM_BOT_USERNAME"] ?? "",
    support_contact: process.env["SUPPORT_CONTACT"] ?? "",
    paykori_enabled: !!process.env["PAYKORI_API_KEY"],
  };
});

export const placeWebsiteOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        product_id: z.string().min(1),
        quantity: z.number().int().min(1).max(20).default(1),
        customer_name: z.string().min(1).max(120),
        customer_email: z.string().email(),
        payment_method: z.string().min(1),
        txid: z.string().min(1).max(200),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const productOut = await getProduct({ data: { id: data.product_id } });
    if (!productOut.ok || !productOut.product) {
      throw new Error(productOut.error ?? "Product not found.");
    }
    const product = mapProduct(productOut.product);
    const unitPrice = product.price;
    const total = Math.round(unitPrice * data.quantity * 100) / 100;
    const orderNo = generateOrderNo();

    const { error: insertErr } = await supabaseAdmin.from("orders").insert({
      order_no: orderNo,
      product_id: data.product_id,
      product_name: product.name,
      quantity: data.quantity,
      unit_price: unitPrice,
      total,
      status: "pending",
      customer_name: data.customer_name,
      customer_email: data.customer_email,
      payment_method: data.payment_method,
      txid: data.txid,
      qorix_order_id: null,
      delivered_content: null,
    });
    if (insertErr) {
      console.error("insert order failed", insertErr);
      throw new Error("Could not create order. Please try again.");
    }

    const verified = await verifyAnyPayment({
      method: data.payment_method,
      txid: data.txid,
      expectedUsd: total,
      orderNo,
      isTxUsed: async (tx) => {
        const { data: rows } = await supabaseAdmin
          .from("orders")
          .select("id")
          .neq("order_no", orderNo)
          .or(`txid.eq.${tx},qorix_order_id.eq.${tx}`)
          .limit(1);
        return Array.isArray(rows) && rows.length > 0;
      },
    });

    if (!verified.ok) {
      return { ok: false as const, error: verified.error ?? "Payment verification pending. Track your order to see updates.", order_no: orderNo };
    }

    const qorixOut = await placeOrder({
      data: {
        product_id: data.product_id,
        quantity: data.quantity,
        customer_name: data.customer_name,
        customer_email: data.customer_email,
      },
    });

    if (!qorixOut.ok || !qorixOut.order) {
      await supabaseAdmin
        .from("orders")
        .update({ status: "paid", paid_at: new Date().toISOString(), notes: `Payment verified but QORIX fulfillment failed: ${qorixOut.error ?? ""}` })
        .eq("order_no", orderNo);
      return { ok: false as const, error: qorixOut.error ?? "Payment verified, but product delivery failed. Support will fulfill manually.", order_no: orderNo };
    }

    const items = qorixOut.order.items ?? [];
    await supabaseAdmin
      .from("orders")
      .update({
        status: "completed",
        paid_at: new Date().toISOString(),
        qorix_order_id: String(qorixOut.order.id ?? qorixOut.order.order_no ?? ""),
        delivered_content: items,
      })
      .eq("order_no", orderNo);

    return { ok: true as const, error: null, order_no: orderNo };
  });

export const getOrderConfirmation = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ order_no: z.string().min(1), email: z.string().email() }).parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("order_no", data.order_no)
      .eq("customer_email", data.email)
      .limit(1)
      .single();
    if (error || !rows) {
      return { ok: false as const, error: "Order not found.", order: null as any };
    }
    const order = rows as any;

    if (order.status === "pending") {
      const verified = await verifyAnyPayment({
        method: order.payment_method,
        txid: order.txid,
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

      if (verified.ok) {
        const qorixOut = await placeOrder({
          data: {
            product_id: order.product_id,
            quantity: order.quantity,
            customer_name: order.customer_name,
            customer_email: order.customer_email,
          },
        });
        if (qorixOut.ok && qorixOut.order) {
          await supabaseAdmin
            .from("orders")
            .update({
              status: "completed",
              paid_at: new Date().toISOString(),
              qorix_order_id: String(qorixOut.order.id ?? qorixOut.order.order_no ?? ""),
              delivered_content: qorixOut.order.items ?? [],
            })
            .eq("order_no", data.order_no);
          order.status = "completed";
          order.delivered_content = qorixOut.order.items ?? [];
        } else {
          await supabaseAdmin
            .from("orders")
            .update({ status: "paid", paid_at: new Date().toISOString(), notes: `Payment verified but QORIX fulfillment failed: ${qorixOut.error ?? ""}` })
            .eq("order_no", data.order_no);
          order.status = "paid";
        }
      }
    }

    return { ok: true as const, error: null, order };
  });
