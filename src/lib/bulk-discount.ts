/**
 * Bulk discount tiers (shared by browser + server). Stored per product in
 * bot_settings under `bulk_discount:<product_id>` as JSON.
 * percent    → % off the normal unit price
 * fixed      → final price per account (USD)
 */
export type BulkTier = { min_qty: number; type: "percent" | "fixed"; value: number };

export const BULK_KEY_PREFIX = "bulk_discount:";

export function parseBulkTiers(raw: string | null | undefined): BulkTier[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((t) => ({
        min_qty: Math.floor(Number(t?.min_qty)),
        type: t?.type === "fixed" ? ("fixed" as const) : ("percent" as const),
        value: Number(t?.value),
      }))
      .filter((t) => t.min_qty >= 1 && Number.isFinite(t.value) && t.value > 0 && (t.type === "fixed" || t.value <= 100))
      .sort((a, b) => a.min_qty - b.min_qty);
  } catch {
    return [];
  }
}

export function tierUnitPrice(basePrice: number, tier: BulkTier): number {
  const p = tier.type === "percent" ? basePrice * (1 - tier.value / 100) : tier.value;
  return Math.max(0, Math.min(basePrice, Math.round(p * 100) / 100));
}

/** Best tier for a quantity, or null if none applies / gives no saving. */
export function activeTier(tiers: BulkTier[], qty: number, basePrice: number): BulkTier | null {
  let best: BulkTier | null = null;
  for (const t of tiers) if (qty >= t.min_qty) best = t;
  if (!best) return null;
  return tierUnitPrice(basePrice, best) < basePrice ? best : null;
}

/** Discount (USD) the bulk tier gives on the whole line. */
export function bulkDiscount(tiers: BulkTier[], qty: number, basePrice: number): number {
  const t = activeTier(tiers, qty, basePrice);
  if (!t) return 0;
  const sub = Math.round(basePrice * qty * 100) / 100;
  const after = Math.round(tierUnitPrice(basePrice, t) * qty * 100) / 100;
  return Math.max(0, Math.round((sub - after) * 100) / 100);
}
