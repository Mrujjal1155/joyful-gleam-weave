/** Shared HTTP handlers for the EPS Payment Forwarding module. */
import type { Json } from "@/integrations/supabase/types";

export const FWD_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-api-key, x-timestamp, x-signature",
  "Cache-Control": "no-store",
};

/**
 * Retries webhook deliveries that are due. Runs opportunistically on public
 * traffic so pending webhooks are not stuck waiting for an external scheduler.
 */
export async function sweepWebhookRetries() {
  try {
    const { processWebhookRetries } = await import("@/lib/forwarding/core.server");
    await processWebhookRetries(5);
  } catch (e) {
    console.error("[forwarding] webhook sweep failed:", e);
  }
}

export async function runForward(request: Request, endpoint: string) {
  try {
    const { handleForwardRequest } = await import("@/lib/forwarding/core.server");
    const result = await handleForwardRequest(request, endpoint);
    void sweepWebhookRetries();
    return Response.json(result.body, { status: result.status, headers: FWD_CORS });
  } catch (e) {
    console.error("[forwarding] forward failed:", e);
    return Response.json({ success: false, message: "Internal error." }, { status: 500, headers: FWD_CORS });
  }
}

/**
 * EPS IPN receiver. The body is untrusted: it must decrypt with our merchant
 * secret key, and nothing is ever marked paid from the payload alone — the
 * gateway is re-queried before a transaction becomes SUCCESS.
 *
 * Handles BOTH forwarded transactions (this module) and the storefront's own
 * EPS orders (existing behaviour, untouched).
 */
export async function runIpnReceive(request: Request) {
  const raw = await request.text().catch(() => "");

  let payload: Record<string, unknown> = {};
  try {
    payload = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    return Response.json({ status: "ERROR", message: "Invalid payload" }, { status: 400 });
  }

  const dataField = String(payload["Data"] ?? payload["data"] ?? "").trim();
  if (!dataField) return Response.json({ status: "ERROR", message: "Invalid payload" }, { status: 400 });

  try {
    const { epsConfig, decryptIpn } = await import("@/lib/eps.server");
    const { loadPaymentSettings } = await import("@/lib/payments/settings.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cfg = epsConfig(await loadPaymentSettings());
    if (!cfg.secretKey) {
      return Response.json({ status: "ERROR", message: "Decryption failed or internal error" }, { status: 500 });
    }

    let ipn: Record<string, unknown>;
    try {
      ipn = JSON.parse(decryptIpn(dataField, cfg.secretKey)) as Record<string, unknown>;
    } catch (err) {
      await supabaseAdmin.from("eps_ipn_logs").insert({
        raw_payload: raw.slice(0, 4000),
        processing_status: "decryption_failed",
        error: err instanceof Error ? err.message.slice(0, 300) : "Decryption failed",
      });
      return Response.json({ status: "ERROR", message: "Invalid payload" }, { status: 400 });
    }

    const str = (k: string) => String(ipn[k] ?? ipn[k.charAt(0).toLowerCase() + k.slice(1)] ?? "").trim();
    const merchantTransactionId = str("MerchantTransactionId");
    const epsTransactionId = str("EpsTransactionId") || str("EPSTransactionId");
    const storeId = str("StoreId");
    const gatewayStatus = str("Status");
    const amount = Number(str("TotalAmount") || str("Amount")) || null;

    // Store the IPN for audit before anything is acted on.
    const { data: logRow } = await supabaseAdmin
      .from("eps_ipn_logs")
      .insert({
        merchant_transaction_id: merchantTransactionId || null,
        eps_transaction_id: epsTransactionId || null,
        amount,
        gateway_status: gatewayStatus || null,
        raw_payload: raw.slice(0, 4000),
        decrypted: JSON.parse(JSON.stringify(ipn)) as Json,
        processing_status: "received",
      })
      .select("id")
      .single();
    const logId = logRow?.id ?? null;

    const setLog = async (fields: {
      processing_status?: string;
      error?: string | null;
      transaction_id?: string | null;
      website_id?: string | null;
    }) => {
      if (logId) await supabaseAdmin.from("eps_ipn_logs").update(fields).eq("id", logId);
    };

    if (!merchantTransactionId && !epsTransactionId) {
      await setLog({ processing_status: "invalid", error: "No transaction reference" });
      return Response.json({ status: "ERROR", message: "Invalid payload" }, { status: 400 });
    }

    // Store must match our own EPS store when the gateway sends one.
    if (storeId && cfg.storeId && storeId !== cfg.storeId) {
      await setLog({ processing_status: "rejected", error: `Unexpected StoreId ${storeId}` });
      return Response.json({ status: "ERROR", message: "Invalid payload" }, { status: 400 });
    }

    const { settleForwardTransaction } = await import("@/lib/forwarding/core.server");
    const fwd = await settleForwardTransaction({ merchantTransactionId, epsTransactionId }, { source: "ipn" });

    if (fwd.handled) {
      let websiteId: string | null = null;
      if (fwd.txId) {
        const { data: tx } = await supabaseAdmin
          .from("eps_forwarding_transactions")
          .select("website_id")
          .eq("id", fwd.txId)
          .maybeSingle();
        websiteId = tx?.website_id ?? null;
      }
      await setLog({
        processing_status: fwd.status === "SUCCESS" ? "processed" : `processed_${fwd.status.toLowerCase()}`,
        transaction_id: fwd.txId ?? null,
        website_id: websiteId,
        error: fwd.error ?? null,
      });
      void sweepWebhookRetries();
      return Response.json({ status: "OK", message: "IPN received and saved successfully" });
    }

    // Not a forwarded payment — fall back to the storefront's own settlement.
    const { settleEpsTransaction } = await import("@/lib/payments/eps-settle.server");
    const own = await settleEpsTransaction({ merchantTransactionId, epsTransactionId }, null).catch(() => null);
    await setLog({
      processing_status: own?.ok ? "processed_storefront" : "storefront_pending",
      error: own?.error ?? null,
    });
    return Response.json({ status: "OK", message: "IPN received and saved successfully" });
  } catch (e) {
    console.error("[eps-ipn] failed:", e);
    return Response.json({ status: "ERROR", message: "Decryption failed or internal error" }, { status: 500 });
  }
}
