import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { inhouseProductInput, inhousePriceUsd } from "@/lib/inhouse-product";

export const listInhouseProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireInhouseAdmin } = await import("@/lib/inhouse-admin.server");
    const db = await requireInhouseAdmin(context);
    const products = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.from("inhouse_products").select("*").order("created_at", { ascending: false }).order("id").range(offset, offset + 999);
      if (error) throw new Error("Could not load in-house products.");
      products.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    const { data: rate, error } = await db.from("currency_rates").select("rate").eq("code", "BDT").maybeSingle();
    if (error) throw new Error("Could not read the exchange rate.");
    return { products, bdtRate: Number(rate?.rate ?? 0) };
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
    const row = { name: data.name, description: data.description, image_url: data.image_url || null, price_usd: price, order_theme: data.order_theme };
    const query = data.id
      ? db.from("inhouse_products").update(row).eq("id", data.id)
      : db.from("inhouse_products").insert(row);
    const { data: saved, error } = await query.select("id").single();
    if (error || !saved) throw new Error("Could not save the in-house product.");
    return { id: saved.id };
  });