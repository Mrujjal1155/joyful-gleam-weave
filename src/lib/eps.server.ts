// Server-only EPS (Easy Payment System) gateway helper.
// Docs: EPS Merchant API Integration Guide v0.5 + Merchant IPN Integration v0.2
// Base: https://pgapi.eps.com.bd/v1
//
// SECURITY MODEL
// - Credentials (username/password/hash key/secret key) never leave the server.
// - A return URL or IPN callback is NEVER trusted on its own: every credit goes
//   through CheckMerchantTransactionStatus (server -> gateway) and the amount is
//   compared with the amount we asked for.

import { createHmac, createDecipheriv } from "crypto";

const DEFAULT_BASE = "https://pgapi.eps.com.bd/v1";

/** The only product label EPS ever sees, for every payment we send. */
export const EPS_PRODUCT_LABEL = "Wallet top-up";


export type EpsConfig = {
  enabled: boolean;
  base: string;
  userName: string;
  password: string;
  hashKey: string;
  merchantId: string;
  storeId: string;
  /** AES-256 secret used to decrypt IPN payloads. */
  secretKey: string;
  /** Configurable EPS transaction type (defaults to the working value, 1). */
  transactionTypeId: number;
  /** BDT per 1 USD */
  rate: number;
};

export function epsConfig(settings: Record<string, string>): EpsConfig {
  const userName = (settings["eps_username"] || process.env["EPS_USERNAME"] || "").trim();
  const password = (settings["eps_password"] || process.env["EPS_PASSWORD"] || "").trim();
  const hashKey = (settings["eps_hash_key"] || process.env["EPS_HASH_KEY"] || "").trim();
  const merchantId = (settings["eps_merchant_id"] || process.env["EPS_MERCHANT_ID"] || "").trim();
  const storeId = (settings["eps_store_id"] || process.env["EPS_STORE_ID"] || "").trim();
  const secretKey = (settings["eps_secret_key"] || process.env["EPS_SECRET_KEY"] || "").trim();
  const base = (settings["eps_base"] || DEFAULT_BASE).trim().replace(/\/+$/, "");
  const rate = Number(settings["bdt_rate"] || 129) || 129;
  const transactionTypeId =
    Number(settings["eps_transaction_type_id"] || process.env["EPS_TRANSACTION_TYPE_ID"] || 1) || 1;
  const ready = !!(userName && password && hashKey && merchantId && storeId);
  return {
    enabled: ready && settings["eps_enabled"] !== "0",
    base,
    userName,
    password,
    hashKey,
    merchantId,
    storeId,
    secretKey,
    transactionTypeId,
    rate,
  };
}

export function usdToBdt(usd: number, rate: number) {
  return Math.round(usd * rate * 100) / 100;
}

export function bdtToUsd(bdt: number, rate: number) {
  return Math.round((bdt / rate) * 100) / 100;
}

/** x-hash: base64( HMAC-SHA512( hashKey, value ) ) */
export function epsHash(hashKey: string, value: string): string {
  return createHmac("sha512", Buffer.from(hashKey, "utf8")).update(value, "utf8").digest("base64");
}

async function readJson(res: Response) {
  const text = await res.text();
  try {
    return { text, json: text ? (JSON.parse(text) as Record<string, unknown>) : {} };
  } catch {
    return { text, json: {} as Record<string, unknown> };
  }
}

function pick(obj: Record<string, unknown> | undefined, keys: string[]): string | null {
  for (const k of keys) {
    const v = obj?.[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return null;
}

/** API 01 — Auth/GetToken */
export async function getToken(cfg: EpsConfig) {
  let res: Response;
  try {
    res = await fetch(`${cfg.base}/Auth/GetToken`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "x-hash": epsHash(cfg.hashKey, cfg.userName),
      },
      body: JSON.stringify({ userName: cfg.userName, password: cfg.password }),
    });
  } catch {
    return { ok: false as const, error: "EPS gateway is unreachable. Please try again." };
  }
  const { text, json } = await readJson(res);
  const token = pick(json, ["token", "Token"]);
  if (!res.ok || !token) {
    const msg =
      res.status >= 500
        ? "EPS payment gateway is temporarily unavailable. Please try again later or use Binance Pay / USDT."
        : (pick(json, ["errorMessage", "ErrorMessage"]) ?? `EPS auth failed (HTTP ${res.status}).`);
    console.error(`EPS GetToken failed [${res.status}]: ${text.slice(0, 300)}`);
    return { ok: false as const, error: msg.slice(0, 200) };
  }
  return { ok: true as const, token };
}

export type EpsInitInput = {
  orderNo: string;
  merchantTransactionId: string;
  amountBdt: number;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | undefined;
  productName: string;
  noOfItem: number;
};

/** API 02 — EPSEngine/InitializeEPS */
export async function initializePayment(cfg: EpsConfig, input: EpsInitInput) {
  const auth = await getToken(cfg);
  if (!auth.ok) return { ok: false as const, error: auth.error };

  const body = {
    merchantId: cfg.merchantId,
    storeId: cfg.storeId,
    CustomerOrderId: input.orderNo,
    merchantTransactionId: input.merchantTransactionId,
    transactionTypeId: cfg.transactionTypeId,
    financialEntityId: 0,
    transitionStatusId: 0,
    totalAmount: Number(input.amountBdt.toFixed(2)),
    version: "1",
    successUrl: input.successUrl,
    failUrl: input.failUrl,
    cancelUrl: input.cancelUrl,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    CustomerAddress: "N/A",
    CustomerCity: "Dhaka",
    CustomerState: "Dhaka",
    CustomerPostcode: "1200",
    CustomerCountry: "BD",
    CustomerPhone: input.customerPhone?.trim() || "01000000000",
    ShippingMethod: "NO",
    NoOfItem: String(input.noOfItem),
    // Callers decide what EPS sees as the product name:
    //   - Own storefront orders send the real product name.
    //   - Forwarded payments from other stores send the uniform "Wallet top-up"
    //     label so EPS settlement reports never expose source-store details.
    ProductName: input.productName || EPS_PRODUCT_LABEL,
    ProductProfile: "digital-goods",

    ProductCategory: "Digital",
  };

  let res: Response;
  try {
    res = await fetch(`${cfg.base}/EPSEngine/InitializeEPS`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${auth.token}`,
        "x-hash": epsHash(cfg.hashKey, input.merchantTransactionId),
      },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false as const, error: "EPS gateway is unreachable. Please try again." };
  }

  const { text, json } = await readJson(res);
  const url = pick(json, ["RedirectURL", "redirectURL", "redirectUrl"]);
  const transactionId = pick(json, ["TransactionId", "transactionId"]);
  if (!res.ok || !url) {
    const msg = pick(json, ["ErrorMessage", "errorMessage"]) ?? `EPS init failed (HTTP ${res.status}).`;
    console.error(`EPS InitializeEPS failed [${res.status}]: ${text.slice(0, 300)}`);
    return { ok: false as const, error: (msg || "EPS did not return a payment link.").slice(0, 200) };
  }
  return { ok: true as const, url, transactionId };
}

export type EpsVerify = {
  status: string;
  amount: number;
  /** Amount credited to the store (total minus gateway fee), when EPS reports it. */
  storeAmount: number;
  merchantTransactionId: string | null;
  epsTransactionId: string | null;
  financialEntity: string;
  transactionType: string;
};

/** API 03 — EPSEngine/CheckMerchantTransactionStatus */
export async function verifyTransaction(
  cfg: EpsConfig,
  ids: { merchantTransactionId?: string | null; epsTransactionId?: string | null },
) {
  const mtx = (ids.merchantTransactionId ?? "").trim();
  const etx = (ids.epsTransactionId ?? "").trim();
  if (!mtx && !etx) return { ok: false as const, error: "No transaction reference." };

  const auth = await getToken(cfg);
  if (!auth.ok) return { ok: false as const, error: auth.error };

  const qs = new URLSearchParams();
  if (mtx) qs.set("merchantTransactionId", mtx);
  if (etx) qs.set("EPSTransactionId", etx);
  // The hash uses whichever id we lead with.
  const hashValue = mtx || etx;

  let res: Response;
  try {
    res = await fetch(`${cfg.base}/EPSEngine/CheckMerchantTransactionStatus?${qs.toString()}`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${auth.token}`,
        "x-hash": epsHash(cfg.hashKey, hashValue),
      },
    });
  } catch {
    return { ok: false as const, error: "EPS gateway is unreachable." };
  }

  const { text, json } = await readJson(res);
  if (!res.ok) {
    console.error(`EPS verify failed [${res.status}]: ${text.slice(0, 300)}`);
    const msg = pick(json, ["ErrorMessage", "errorMessage"]) ?? `EPS verification failed (HTTP ${res.status}).`;
    return { ok: false as const, error: msg.slice(0, 200) };
  }

  const info: EpsVerify = {
    status: (pick(json, ["Status", "status"]) ?? "").toLowerCase(),
    amount: Number(pick(json, ["TotalAmount", "totalAmount"]) ?? 0) || 0,
    storeAmount: Number(pick(json, ["StoreAmount", "storeAmount"]) ?? 0) || 0,
    merchantTransactionId: pick(json, ["MerchantTransactionId", "merchantTransactionId"]),
    epsTransactionId: pick(json, ["EpsTransactionId", "epsTransactionId", "EPSTransactionId"]),
    financialEntity: pick(json, ["FinancialEntity", "financialEntity"]) ?? "",
    transactionType: pick(json, ["TransactionType", "transactionType"]) ?? "",
  };
  return { ok: true as const, info };
}

export function isPaid(status: string) {
  return ["success", "successful", "completed", "complete", "paid", "approved"].includes(
    (status || "").toLowerCase(),
  );
}

/** Decrypt an IPN payload: "base64IV:base64CipherText", AES-256-CBC + PKCS7. */
export function decryptIpn(encrypted: string, secretKey: string): string {
  const parts = (encrypted ?? "").split(":");
  if (parts.length !== 2) throw new Error("Invalid encrypted data format");
  const iv = Buffer.from(parts[0]!, "base64");
  const cipher = Buffer.from(parts[1]!, "base64");

  let keyBytes = Buffer.from(secretKey, "utf8");
  if (keyBytes.length > 32) keyBytes = keyBytes.subarray(0, 32);
  else if (keyBytes.length < 32) keyBytes = Buffer.concat([keyBytes, Buffer.alloc(32 - keyBytes.length)]);

  const decipher = createDecipheriv("aes-256-cbc", keyBytes, iv);
  decipher.setAutoPadding(true);
  return Buffer.concat([decipher.update(cipher), decipher.final()]).toString("utf8");
}

/** A unique, EPS-compatible merchant transaction id (min 10 digits). */
export function newMerchantTransactionId(): string {
  const ts = Date.now().toString();
  const rand = Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0");
  return `${ts}${rand}`;
}
