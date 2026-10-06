import { zinipayConfig, verifyInvoice } from '@/lib/zinipay.server';
import { loadPaymentSettings } from './settings.server';
import { claimPayment } from './verify.server';
import { fulfilPaidOrder, type OrderRow } from './fulfil.server';

export async function settleZinipay(invoiceId: string) {
  const cfg = zinipayConfig(await loadPaymentSettings());
  if (!cfg.ready || cfg.apiKey.startsWith('sandbox_test_')) return { ok: false };
  // Bind to an invoice saved BEFORE redirect; never accept a callback order hint.
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: row } = await supabaseAdmin.from('orders').select('*').eq('payment_method', 'zinipay').eq('txid', `ZPI-${invoiceId}`).maybeSingle();
  if (!row) return { ok: false };
  const match = /(?:^| \| )ZINI_BDT:(\d+(?:\.\d+)?)(?:$| \| )/.exec(row.notes ?? '');
  const expected = Number(match?.[1]);
  if (!Number.isFinite(expected) || expected <= 0) return { ok: false };
  const verified = await verifyInvoice(cfg, invoiceId);
  if (!verified.ok || verified.info.status !== 'COMPLETED' || Math.round(verified.info.amount * 100) !== Math.round(expected * 100)) return { ok: false };
  if (row.status === 'completed') return { ok: true };
  if (row.status !== 'paid' && !await claimPayment(row.order_no, `ZPI-${invoiceId}`)) return { ok: false };
  const result = await fulfilPaidOrder({ ...row, status: 'paid' } as OrderRow);
  return { ok: result.ok };
}
