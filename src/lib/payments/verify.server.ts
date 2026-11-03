import { findByTxId, findCryptoDeposit, findPayTransaction } from "@/lib/binance.server";
import { epsConfig, verifyTransaction, isPaid, bdtToUsd } from "@/lib/eps.server";
import { loadPaymentSettings } from "@/lib/payments/settings.server";

export type VerifyInput = {
  method: string;
  txid: string;
  expectedUsd: number;
  orderNo: string;
  isTxUsed: (tx: string) => Promise<boolean>;
};

/** `txId` is the real provider transaction that paid — store it on the order. */
export type VerifyResult =
  | { ok: true; amount: number; txId: string }
  | { ok: false; pending: boolean; error?: string };

export async function verifyPayment(input: VerifyInput): Promise<VerifyResult> {
  const method = input.method.toLowerCase().trim();
  const txid = input.txid.trim();
  if (!txid) return { ok: false, pending: true, error: "Transaction ID is required." };

  // Hosted invoices must only be settled by their provider-specific verifier.
  // Never treat a hosted invoice as a Binance/on-chain transaction.
  if (method === "zinipay" || method === "paykori" || method === "quickcash") {
    return { ok: false, pending: true, error: "Waiting for secure gateway verification." };
  }

  if (method === "eps" || method.startsWith("eps") || ["bkash", "nagad", "rocket", "card"].includes(method)) {
    return verifyEpsPayment(input);
  }

  return verifyCryptoPayment(input);
}

/**
 * Atomically marks a pending order paid with the transaction that paid it.
 * The unique index on paid txids makes a second order with the same payment
 * fail here — before the supplier is ever called.
 */
export async function claimPayment(orderNo: string, txId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("orders")
    .update({ txid: txId, status: "paid", paid_at: new Date().toISOString() })
    .eq("order_no", orderNo)
    .in("status", ["pending", "failed"])
    .select("id, coupon_code");
  if (error) {
    console.error("claimPayment rejected", orderNo, error.message);
    return false;
  }
  if (!data || data.length === 0) return false;
  await countCouponUse(data[0]?.coupon_code ?? null);
  return true;
}

/** A coupon use is counted only once its order is actually paid. */
export async function countCouponUse(code: string | null | undefined) {
  if (!code) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin.from("coupons").select("used_count").eq("code", code).maybeSingle();
  if (!row) return;
  await supabaseAdmin
    .from("coupons")
    .update({ used_count: Number(row.used_count ?? 0) + 1 })
    .eq("code", code);
}

async function verifyCryptoPayment(input: VerifyInput): Promise<VerifyResult> {
  const expected = input.expectedUsd;
  const txid = input.txid.trim();

  // Exact TXID / order id match first — but a transaction can pay only one order.
  const exact = await findByTxId(txid);
  if (exact.ok) {
    if (await input.isTxUsed(txid)) {
      return { ok: false, pending: false, error: "This transaction was already used for another order." };
    }
    if (Math.abs(exact.amount - expected) < 0.01) {
      return { ok: true, amount: exact.amount, txId: txid };
    }
    return { ok: false, pending: false, error: `Transaction amount ${exact.amount} does not match expected ${expected}.` };
  }

  const method = input.method.toLowerCase();
  if (method === "binance") {
    const match = await findPayTransaction(expected, input.isTxUsed);
    if (match.ok) return { ok: true, amount: match.amount, txId: match.txId };
    return { ok: false, pending: true, error: match.error ?? "Binance Pay transfer not found yet." };
  }

  const network = method === "usdt_bep20" ? "BSC" : method === "usdt_trc20" ? "TRX" : null;
  const match = await findCryptoDeposit(expected, network, input.isTxUsed);
  if (match.ok) return { ok: true, amount: match.amount, txId: match.txId };
  return { ok: false, pending: true, error: match.error ?? "On-chain deposit not found yet." };
}

async function verifyEpsPayment(input: VerifyInput): Promise<VerifyResult> {
  const cfg = epsConfig(await loadPaymentSettings());
  if (!cfg.enabled) {
    return { ok: false, pending: true, error: "EPS is not configured on this store." };
  }
  const v = await verifyTransaction(cfg, { merchantTransactionId: input.txid });
  if (!v.ok) {
    return { ok: false, pending: true, error: v.error ?? "EPS verification failed." };
  }
  const usd = bdtToUsd(v.info.amount, cfg.rate);
  if (!isPaid(v.info.status)) {
    return { ok: false, pending: true, error: `EPS status: ${v.info.status || "unknown"}. Waiting for completion.` };
  }
  if (usd + 0.5 < input.expectedUsd) {
    return { ok: false, pending: false, error: `EPS amount ${usd} USD does not cover the expected ${input.expectedUsd} USD.` };
  }
  if (await input.isTxUsed(input.txid)) {
    return { ok: false, pending: false, error: "This transaction was already used for another order." };
  }
  return { ok: true, amount: usd, txId: input.txid };
}
