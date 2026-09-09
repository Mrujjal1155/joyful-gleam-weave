import { createServerFn } from "@tanstack/react-start";

export const listCurrencyRates = createServerFn({ method: "GET" }).handler(async () => {
  return [] as Array<{
    code: string;
    rate: number;
    is_active: boolean;
    locale_tag?: string | null;
  }>;
});
