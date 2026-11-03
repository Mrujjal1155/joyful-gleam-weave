/** Server-only reader for the payment-related admin settings. */

export type PaymentSettings = Record<string, string>;

const KEYS = [
  "binance_status",
  "binance_mode",
  "binance_pay",
  "binance_enable_payid",
  "binance_enable_crypto",
  "usdt_bep20",
  "usdt_trc20",
  "dollar_rate",
  "bdt_rate",
  "eps_enabled",
  "eps_base",
  "eps_username",
  "eps_password",
  "eps_hash_key",
  "eps_merchant_id",
  "eps_store_id",
  "eps_secret_key",
  "eps_transaction_type_id",
  "pay_instructions",
  "paykori_enabled",
  "paykori_api_key",
  "paykori_base",
  "zinipay_enabled",
  "oxapay_enabled",
  "quickcash_enabled",
];

export async function loadPaymentSettings(): Promise<PaymentSettings> {
  const out: PaymentSettings = {};
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("bot_settings").select("key,value").in("key", KEYS);
    for (const r of data ?? []) out[r.key as string] = ((r as { value: string | null }).value ?? "").toString();
  } catch (e) {
    console.error("[payments] settings load failed:", e);
  }
  // bdt_rate drives EPS BDT conversion; the admin field is called dollar_rate.
  if (!out["bdt_rate"] && out["dollar_rate"]) out["bdt_rate"] = out["dollar_rate"];
  // Gateway keys saved by admins live in the locked payment_credentials table.
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("payment_credentials" as never).select("name,value").in("name", ["zinipay_api_key", "oxapay_api_key", "quickcash_public_key", "quickcash_api_secret", "quickcash_webhook_secret"]);
    for (const row of (data ?? []) as { name: string; value?: string }[]) if (row.value) out[`__${row.name}`] = row.value;
  } catch (e) {
    console.error("[payments] credential load failed:", e);
  }
  return out;
}

