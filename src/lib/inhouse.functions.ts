import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { inhouseProductInput, inhousePriceUsd } from "@/lib/inhouse-product";
import { z } from "zod";
import { parseStock, stockUploadInput } from "@/lib/inhouse-stock";

export const listInhouseProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireInhouseAdmin } = await import("@/lib/inhouse-admin.server");
    const db = await requireInhouseAdmin(context);
    const products = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.from("inhouse_products").select("*").eq("archived", false).order("created_at", { ascending: false }).order("id").range(offset, offset + 999);
      if (error) throw new Error("Could not load in-house products.");
      products.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    const { data: rate, error } = await db.from("currency_rates").select("rate").eq("code", "BDT").maybeSingle();
    if (error) throw new Error("Could not read the exchange rate.");
    const { listQorixProducts } = await import("@/lib/qorix.server");
    const catalogue = await listQorixProducts();
    return { products, bdtRate: Number(rate?.rate ?? 0), categories: catalogue.categories };
  });

export const saveInhouseProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inhouseProductInput.parse(input))
  .handler(async ({ data, context }) => {
    const { requireInhouseAdmin } = await import("@/lib/inhouse-admin.server");
    const db = await requireInhouseAdmin(context);
    const { data: rate, error: rateError } = await db.from("currency_rates").select("rate").eq("code", "BDT").maybeSingle();
    if (rateError) throw new Error("Could not read the exchange rate.");
    const price = inhousePriceUsd(data.price_bdt, Number(rate?.rate ?? 0));
    if (price <= 0) throw new Error("Price is too small for the current exchange rate.");
    const bdtRate = Number(rate?.rate ?? 0);
    const row = {
      name: data.name, description: data.description, image_url: data.image_url || null, price_usd: price, order_theme: data.order_theme,
      emoji: data.emoji, old_price_usd: data.old_price_bdt === null ? null : inhousePriceUsd(data.old_price_bdt, bdtRate),
      cost_usd: data.cost_bdt === null ? null : inhousePriceUsd(data.cost_bdt, bdtRate), category_id: data.category_id,
      delivery_time: data.delivery_time, badge: data.badge, important_note: data.important_note, quick_guide: data.quick_guide, details: data.details, active: data.active,
    };
    const query = data.id
      ? db.from("inhouse_products").update(row).eq("id", data.id).eq("archived", false)
      : db.from("inhouse_products").insert(row);
    const { data: saved, error } = await query.select("id").single();
    if (error || !saved) throw new Error("Could not save the in-house product.");
    return { id: saved.id };
  });

export const listInhouseStock = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ product_id: z.string().uuid(), page: z.number().int().min(0).default(0) }).parse(input))
  .handler(async ({ data, context }) => {
    const { requireInhouseAdmin } = await import("@/lib/inhouse-admin.server");
    const db = await requireInhouseAdmin(context);
    const [{ data: product, error: productError }, { data: items, count, error }] = await Promise.all([
      db.from("inhouse_products").select("*").eq("id", data.product_id).eq("archived", false).single(),
      db.from("inhouse_stock").select("id,content,format,status,order_no,created_at", { count: "exact" }).eq("product_id", data.product_id).order("created_at", { ascending: false }).order("id").range(data.page * 50, data.page * 50 + 49),
    ]);
    if (error || productError || !product) throw new Error("Could not load product stock.");
    return { product, items: items ?? [], total: count ?? 0 };
  });

export const uploadInhouseStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => stockUploadInput.parse(input))
  .handler(async ({ data, context }) => {
    const { requireInhouseAdmin } = await import("@/lib/inhouse-admin.server");
    const db = await requireInhouseAdmin(context);
    const items = parseStock(data.text, data.format);
    if (!items.length) throw new Error("No stock items found.");
    const { data: result, error } = await db.rpc("import_inhouse_stock", { p_product_id: data.product_id, p_items: items });
    if (error) throw new Error("Could not upload stock. Check the selected format and try again.");
    const summary = z.object({ added: z.number().int(), duplicates: z.number().int() }).parse(result);
    // Wake previously paid, unfulfilled orders on restock; bounded, never from page load.
    const { resumeInhouseOrders } = await import("@/lib/inhouse-delivery.server");
    const { keepAlive } = await import("@/lib/background.server");
    keepAlive(resumeInhouseOrders(data.product_id)).catch((error: unknown) => console.error("[inhouse] restock recovery failed", error instanceof Error ? error.message : "Unknown error"));
    return summary;
  });

export const updateInhouseStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), active: z.boolean(), archive: z.boolean().default(false) }).parse(input))
  .handler(async ({ data, context }) => {
    const { requireInhouseAdmin } = await import("@/lib/inhouse-admin.server");
    const db = await requireInhouseAdmin(context);
    const { error } = await db.from("inhouse_products").update({ active: data.archive ? false : data.active, archived: data.archive }).eq("id", data.id);
    if (error) throw new Error("Could not update product status.");
    return { ok: true };
  });

export const retireInhouseStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { requireInhouseAdmin } = await import("@/lib/inhouse-admin.server");
    const db = await requireInhouseAdmin(context);
    const { data: retired, error } = await db.rpc("retire_inhouse_stock", { p_id: data.id });
    if (error || retired !== true) throw new Error("Only available stock can be removed.");
    return { ok: true };
  });