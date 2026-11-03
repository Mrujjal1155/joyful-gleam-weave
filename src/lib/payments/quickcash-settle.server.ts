import { quickcashConfig, getQuickCashStatus } from "@/lib/quickcash.server";
import { loadPaymentSettings } from "./settings.server";
import { claimPayment } from "./verify.server";
import { fulfilPaidOrder, type OrderRow } from "./fulfil.server";

/** Settle a QuickCash order only after QuickCash itself reports the stored invoice as paid. */
export async function settleQuickCash(invoiceId: string) {
  const cfg = quickcashConfig(await loadPaymentSettings());
  if (!cfg.ready || cfg.testMode) return { ok: false };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Bind to the invoice saved BEFORE redirect; never trust the callback's order hint.
  const { data: row } = await supabaseAdmin.from("orders").select("*").eq("payment_method", "quickcash").eq("txid", `QCI-${invoiceId}`).maybeSingle();
  if (!row) return { ok: false };
  const match = /(?:^| \| )QC_BDT:(\d+(?:\.\d+)?)(?:$| \| )/.exec(row.notes ?? "");
  const expected = Number(match?.[1]);
  if (!Number.isFinite(expected) || expected <= 0) return { ok: false };
  const s = await getQuickCashStatus(cfg, invoiceId);
  if (!s.ok || s.info.status.toLowerCase() !== "success") return { ok: false };
  if (Math.abs(s.info.amount - expected) > 0.01) return { ok: false };
  if (row.status === "completed") return { ok: true };
  if (row.status !== "paid" && !(await claimPayment(row.order_no, `QCI-${invoiceId}`))) return { ok: false };
  const result = await fulfilPaidOrder({ ...row, status: "paid" } as OrderRow);
  return { ok: result.ok };
}
