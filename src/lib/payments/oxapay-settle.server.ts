import { oxapayConfig, getOxaPayment } from "@/lib/oxapay.server";
import { loadPaymentSettings } from "./settings.server";
import { claimPayment } from "./verify.server";
import { fulfilPaidOrder, type OrderRow } from "./fulfil.server";

/** Settle an OxaPay order only after OxaPay itself reports the invoice as paid. */
export async function settleOxapay(trackId: string) {
  const cfg = oxapayConfig(await loadPaymentSettings());
  if (!cfg.ready) return { ok: false };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin.from("orders").select("*").eq("payment_method", "oxapay").eq("txid", `OXA-${trackId}`).maybeSingle();
  if (!row) return { ok: false };
  const match = /(?:^| \| )OXA_USD:(\d+(?:\.\d+)?)(?:$| \| )/.exec(row.notes ?? "");
  const expected = Number(match?.[1]);
  if (!Number.isFinite(expected) || expected <= 0) return { ok: false };
  const p = await getOxaPayment(cfg, trackId);
  if (!p.ok || p.info.status.toLowerCase() !== "paid") return { ok: false };
  if (p.info.currency.toUpperCase() !== "USD" || Math.abs(p.info.amount - expected) > 0.01) return { ok: false };
  if (p.info.order_id && p.info.order_id !== row.order_no) return { ok: false };
  if (row.status === "completed") return { ok: true };
  if (row.status !== "paid" && !(await claimPayment(row.order_no, `OXA-${trackId}`))) return { ok: false };
  const result = await fulfilPaidOrder({ ...row, status: "paid" } as OrderRow);
  return { ok: result.ok };
}
