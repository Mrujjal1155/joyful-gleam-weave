import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export const inhouseProductInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(20000),
  image_url: z.string().max(2048).refine((value) => {
    if (!value || /^\/api\/public\/asset\/[a-zA-Z0-9/_\-.%]+$/.test(value)) return true;
    try { return new URL(value).protocol === "https:"; } catch { return false; }
  }, "Use an uploaded image or an HTTPS image URL."),
  price_bdt: z.number().finite().positive().max(10000000),
  order_theme: z.enum(["default", "wizard"]),
  emoji: z.string().trim().max(40).default(""),
  old_price_bdt: z.number().positive().max(10000000).nullable().default(null),
  cost_bdt: z.number().nonnegative().max(10000000).nullable().default(null),
  category_id: z.string().max(200).nullable().default(null),
  delivery_time: z.string().trim().max(200).default("Instant delivery"),
  badge: z.string().trim().max(80).default(""),
  important_note: z.string().trim().max(20000).default(""),
  quick_guide: z.string().trim().max(20000).default(""),
  details: z.array(z.object({ label: z.string().trim().min(1).max(100), value: z.string().trim().min(1).max(2000) })).max(50).default([]),
  active: z.boolean().default(false),
});

export function inhousePriceUsd(priceBdt: number, rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Configure the BDT exchange rate first.");
  return Math.round(priceBdt / rate * 100) / 100;
}

export type InhouseProduct = Database["public"]["Tables"]["inhouse_products"]["Row"];