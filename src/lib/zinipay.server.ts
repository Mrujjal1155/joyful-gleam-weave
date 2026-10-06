import { z } from "zod";

const paymentUrl = z.string().url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && url.hostname === "secure.zinipay.com" && /^\/(?:[A-Za-z0-9_-]+\/)?payment\/[A-Za-z0-9_-]+$/.test(url.pathname);
});
const invoiceSchema = z.object({
  invoice_id: z.string().min(1).max(100),
  transaction_id: z.string().min(1).max(100),
  amount: z.coerce.number().positive().finite(),
  without_fee: z.coerce.number().positive().finite().optional(),
  withoutFee: z.coerce.number().positive().finite().optional(),
  metadata: z.object({ order_id: z.string().optional() }).passthrough().optional(),
  status: z.enum(["PENDING", "COMPLETED", "FAILED"]),
});
export function zinipayConfig(settings: Record<string, string>) {
  const apiKey = (settings['__zinipay_api_key'] || process.env['ZINIPAY_API_KEY'] || "").trim();
  const rate = Number(settings['bdt_rate'] || settings['dollar_rate'] || 130);
  return { apiKey, ready: !!apiKey, enabled: !!apiKey && !apiKey.startsWith('sandbox_test_') && settings['zinipay_enabled'] === '1', rate: Number.isFinite(rate) && rate > 0 ? rate : 130 };
}
export type ZiniConfig = ReturnType<typeof zinipayConfig>;
async function call(cfg: ZiniConfig, endpoint: 'create' | 'verify', input: unknown) {
  try {
    const response = await fetch(`https://api.zinipay.com/v1/payment/${endpoint}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'zini-api-key': cfg.apiKey },
      body: JSON.stringify(input), signal: AbortSignal.timeout(20000), redirect: 'manual',
    });
    if (response.status >= 300 && response.status < 400) return { status: response.status, ok: false, json: null };
    const json: unknown = await response.json().catch(() => null);
    return { status: response.status, ok: response.ok, json };
  } catch (e) { console.error('[zinipay] request failed:', e); return { status: 0, ok: false, json: null }; }
}
export async function createInvoice(cfg: ZiniConfig, input: { amount: number; name: string; email: string; orderNo: string; returnUrl: string; cancelUrl: string; webhookUrl: string }) {
  const response = await call(cfg, 'create', {
    amount: input.amount, cus_name: input.name, cus_email: input.email,
    metadata: { order_id: input.orderNo }, redirect_url: input.returnUrl,
    cancel_url: input.cancelUrl, webhook_url: input.webhookUrl,
  });
  const result = z.object({ status: z.literal(true), payment_url: paymentUrl }).safeParse(response.json);
  if (!response.ok || !result.success) return { ok: false as const, error: 'ZiniPay could not create the invoice. Check the brand key and registered website domain.' };
  const url = new URL(result.data.payment_url);
  const invoiceId = url.pathname.split('/').pop();
  if (!invoiceId) return { ok: false as const, error: 'ZiniPay returned an invalid invoice.' };
  return { ok: true as const, url: url.href, invoiceId };
}
export async function verifyInvoice(cfg: ZiniConfig, invoiceId: string) {
  const response = await call(cfg, 'verify', { invoice_id: invoiceId });
  const parsed = invoiceSchema.safeParse(response.json);
  if (!response.ok || !parsed.success || parsed.data.invoice_id !== invoiceId) return { ok: false as const, error: 'ZiniPay invoice could not be verified.' };
  return { ok: true as const, info: parsed.data };
}
export async function testZinipay(cfg: ZiniConfig) {
  if (!cfg.ready) return { ok: false, message: 'ZiniPay API key has not been configured securely.' };
  const response = await call(cfg, 'verify', { invoice_id: 'CONNECTION-TEST' });
  const message = z.object({ message: z.string() }).safeParse(response.json);
  if (response.status === 404 && message.success && /^(Test )?invoice not found( or expired)?\.?$/i.test(message.data.message)) {
    return { ok: true, message: `${cfg.apiKey.startsWith('sandbox_test_') ? 'Test connection' : 'Connection'} accepted — invoice creation and registered domain still need verification.` };
  }
  if (response.status === 401 || response.status === 403) return { ok: false, message: 'ZiniPay rejected the API key or brand access.' };
  return { ok: false, message: response.status === 0 ? 'ZiniPay is temporarily unreachable.' : `Connection could not be confirmed (HTTP ${response.status}).` };
}
