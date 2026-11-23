import { z } from "zod";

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
});

export function inhousePriceUsd(priceBdt: number, rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Configure the BDT exchange rate first.");
  return Math.round(priceBdt / rate * 100) / 100;
}

export type InhouseProduct = {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  price_usd: number;
  order_theme: string;
};