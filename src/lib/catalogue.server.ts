import { listQorixProducts, getQorixProduct, type QorixProduct } from "@/lib/qorix.server";
import { publicDb } from "@/lib/public-db.server";
import type { Database } from "@/integrations/supabase/types";

// Explicit projection: purchase cost and account contents must never enter public data.
const PUBLIC_FIELDS = "id,name,description,image_url,price_usd,order_theme,emoji,old_price_usd,category_id,delivery_time,badge,important_note,quick_guide,details,active,archived,available_stock,sold_count" as const;
export type PublicInhouseProduct = Pick<Database["public"]["Tables"]["inhouse_products"]["Row"], "id" | "name" | "description" | "image_url" | "price_usd" | "order_theme" | "emoji" | "old_price_usd" | "category_id" | "delivery_time" | "badge" | "important_note" | "quick_guide" | "details" | "active" | "archived" | "available_stock" | "sold_count">;
export type CatalogueProduct = QorixProduct & { inhouse?: PublicInhouseProduct };

function mapInhouse(p: PublicInhouseProduct): CatalogueProduct {
  return { id: `inhouse:${p.id}`, name: p.name, price: Number(p.price_usd), description: p.description, image_url: p.image_url,
    retail_price: p.old_price_usd, category_id: p.category_id, delivery_type: "auto", instant: true, stock: p.available_stock, in_stock: p.available_stock > 0, inhouse: p };
}

export async function listCatalogueProducts() {
  const [supplier, local] = await Promise.all([listQorixProducts(), (async () => {
    const db = publicDb();
    const rows: PublicInhouseProduct[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from("inhouse_products").select(PUBLIC_FIELDS).eq("active", true).eq("archived", false).order("id").range(from, from + 999);
      if (error) throw new Error("Could not read in-house catalogue.");
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) return rows;
    }
  })()]);
  return { ...supplier, ok: supplier.ok || local.length > 0, products: [...supplier.products, ...local.map(mapInhouse)] as CatalogueProduct[] };
}

export async function getCatalogueProduct(id: string): Promise<{ ok: boolean; error: string | null; product: CatalogueProduct | null }> {
  if (!id.startsWith("inhouse:")) return getQorixProduct(id);
  const uuid = id.slice(8);
  if (!/^[0-9a-f-]{36}$/i.test(uuid)) return { ok: false, error: "Product not found.", product: null };
  const { data, error } = await publicDb().from("inhouse_products").select(PUBLIC_FIELDS).eq("id", uuid).eq("active", true).eq("archived", false).maybeSingle();
  return { ok: !error && !!data, error: !data || error ? "Product not found." : null, product: data ? mapInhouse(data) : null };
}