import { createServerFn } from "@tanstack/react-start";
import type { SiteContent } from "@/lib/site-content";

/** Public, editable website content (logo, footer, contact, page copy). */
export const getSiteContent = createServerFn({ method: "GET" }).handler(async (): Promise<SiteContent> => {
  const { publicDb } = await import("@/lib/public-db.server");
  const { data } = await publicDb().from("bot_settings").select("key, value");
  const out: SiteContent = {};
  for (const row of data ?? []) {
    if (row.key.startsWith("site_") && row.value) out[row.key] = row.value;
  }
  return out;
});
