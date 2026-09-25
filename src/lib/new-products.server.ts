/**
 * New supplier products start hidden + "pending review" until an admin turns
 * them on. The very first run records the current catalogue as already known
 * so existing live products are never hidden.
 */
const BASELINE_KEY = "catalogue_baseline_done";

export async function registerNewProducts(ids: string[], knownIds: Set<string>): Promise<Set<string>> {
  const unknown = ids.filter((id) => !knownIds.has(id));
  if (!unknown.length) return new Set();
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: flag } = await supabaseAdmin.from("bot_settings").select("value").eq("key", BASELINE_KEY).maybeSingle();
    const baseline = !flag?.value;
    const rows = unknown.map((product_id) => ({
      product_id,
      hidden: !baseline,
      pending_review: !baseline,
    }));
    await supabaseAdmin.from("product_overrides").upsert(rows, { onConflict: "product_id", ignoreDuplicates: true });
    if (baseline) {
      await supabaseAdmin.from("bot_settings").upsert({ key: BASELINE_KEY, value: new Date().toISOString() }, { onConflict: "key" });
      return new Set();
    }
    return new Set(unknown);
  } catch {
    // If registration fails, keep unknown products off the storefront to be safe.
    return new Set(unknown);
  }
}
