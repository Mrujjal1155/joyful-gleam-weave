import { createServerFn } from "@tanstack/react-start";
import { parseVipMap } from "@/lib/vip-offers";

/** Public: which supplier product each VIP Pass card sells (card slot → product id). */
export const getVipOfferMap = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { publicDb } = await import("@/lib/public-db.server");
    const { data } = await publicDb().from("bot_settings").select("value").eq("key", "vip_offer_map").maybeSingle();
    return parseVipMap(data?.value);
  } catch {
    return {} as Record<string, string>;
  }
});
