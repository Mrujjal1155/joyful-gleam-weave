import { createServerFn } from "@tanstack/react-start";

export const listCurrencyRates = createServerFn({ method: "GET" }).handler(async () => {
  const { publicDb } = await import("@/lib/public-db.server");
  const { data } = await publicDb()
    .from("currency_rates")
    .select("code, rate, is_active, locale_tag");
  return (data ?? []).map((r) => ({
    code: String(r.code),
    rate: Number(r.rate),
    is_active: !!r.is_active,
    locale_tag: r.locale_tag ?? null,
  })) as Array<{ code: string; rate: number; is_active: boolean; locale_tag?: string | null }>;
});
