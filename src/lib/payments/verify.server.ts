"use server";

import { findByTxId, findCryptoDeposit, findPayTransaction } from "@/lib/binance.server";
import { paykoriConfig, verifyPayment as verifyPaykori, isPaid, bdtToUsd } from "@/lib/paykori.server";

export type VerifyInput = {
  method: string;
  txid: string;
  expectedUsd: number;
  orderNo: string;
  isTxUsed: (tx: string) => Promise<boolean>;
};

export type VerifyResult = { ok: true; amount: number } | { ok: false; pending: boolean; error?: string };

export async function verifyPayment(input: VerifyInput): Promise<VerifyResult> {
  const method = input.method.toLowerCase().trim();
  const txid = input.txid.trim();
  if (!txid) return { ok: false, pending: true, error: "Transaction ID is required." };

  if (method === "paykori" || method.startsWith("paykori") || ["bkash", "nagad", "rocket"].includes(method)) {
    return verifyPaykoriPayment(input);
  }

  return verifyCryptoPayment(input);
}

async function verifyCryptoPayment(input: VerifyInput): Promise<VerifyResult> {
  const expected = input.expectedUsd;
  const txid = input.txid;

  // Exact TXID / order id match first.
  const exact = await findByTxId(txid);
  if (exact.ok) {
    if (Math.abs(exact.amount - expected) < 0.01) {
      return { ok: true, amount: exact.amount };
    }
    return { ok: false, pending: false, error: `Transaction amount ${exact.amount} does not match expected ${expected}.` };
  }

  const method = input.method.toLowerCase();
  if (method === "binance") {
    const match = await findPayTransaction(expected, input.isTxUsed);
    if (match.ok) return { ok: true, amount: match.amount };
    return { ok: false, pending: true, error: match.error ?? "Binance Pay transfer not found yet." };
  }

  const network = method === "usdt_bep20" ? "BSC" : method === "usdt_trc20" ? "TRX" : null;
  const match = await findCryptoDeposit(expected, network, input.isTxUsed);
  if (match.ok) return { ok: true, amount: match.amount };
  return { ok: false, pending: true, error: match.error ?? "On-chain deposit not found yet." };
}

async function verifyPaykoriPayment(input: VerifyInput): Promise<VerifyResult> {
  const cfg = paykoriConfig({});
  if (!cfg.enabled) {
    return { ok: false, pending: true, error: "Paykori is not configured on this store." };
  }
  const v = await verifyPaykori(cfg, input.txid);
  if (!v.ok) {
    return { ok: false, pending: true, error: v.error ?? "Paykori verification failed." };
  }
  const usd = bdtToUsd(v.info.amount, cfg.rate);
  if (!isPaid(v.info.status)) {
    return { ok: false, pending: true, error: `Paykori status: ${v.info.status}. Waiting for completion.` };
  }
  if (Math.abs(usd - input.expectedUsd) > 0.5) {
    return { ok: false, pending: false, error: `Paykori amount ${usd} USD does not match expected ${input.expectedUsd} USD.` };
  }
  return { ok: true, amount: usd };
}
