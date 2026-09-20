import { createFileRoute } from "@tanstack/react-router";

/**
 * EPS IPN (Instant Payment Notification) receiver.
 *
 * The body is UNTRUSTED: anybody can POST here. The payload is AES-256-CBC
 * encrypted with the merchant secret key — if it cannot be decrypted we reject
 * it. Even then, nothing is delivered until the gateway itself confirms the
 * transaction through CheckMerchantTransactionStatus.
 */
async function run(request: Request) {
  let raw = "";
  try {
    raw = await request.text();
  } catch {
    raw = "";
  }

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
    const cfg = epsConfig(await loadPaymentSettings());
    if (!cfg.secretKey) {
      return Response.json({ status: "ERROR", message: "Decryption failed or internal error" }, { status: 500 });
    }

    const json = decryptIpn(dataField, cfg.secretKey);
    const ipn = JSON.parse(json) as Record<string, unknown>;

    const merchantTransactionId = String(ipn["MerchantTransactionId"] ?? "").trim();
    const epsTransactionId = String(ipn["EpsTransactionId"] ?? "").trim();

    const { settleEpsTransaction } = await import("@/lib/payments/eps-settle.server");
    await settleEpsTransaction({ merchantTransactionId, epsTransactionId }, null).catch(() => null);

    return Response.json({ status: "OK", message: "IPN received and saved successfully" });
  } catch (e) {
    console.error("[eps-ipn] failed:", e);
    return Response.json({ status: "ERROR", message: "Decryption failed or internal error" }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/public/eps/ipn")({
  server: { handlers: { POST: ({ request }) => run(request) } },
});
