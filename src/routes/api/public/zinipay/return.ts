import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
async function run(request: Request) {
  const url = new URL(request.url);
  const query = z.object({ order: z.string().min(1).max(100), email: z.string().email().max(254), invoice_id: z.string().max(100).regex(/^[A-Za-z0-9_-]+$/).optional(), cancel: z.string().optional() }).safeParse(Object.fromEntries(url.searchParams));
  if (query.success && query.data.invoice_id && query.data.cancel !== '1') {
    const { settleZinipay } = await import('@/lib/payments/zinipay-settle.server');
    await settleZinipay(query.data.invoice_id).catch(() => null);
  }
  const to = query.success ? `/order/confirmation?${new URLSearchParams({ order: query.data.order, email: query.data.email })}` : '/store';
  return new Response(null, { status: 302, headers: { Location: new URL(to, url.origin).href, 'Cache-Control': 'no-store' } });
}
export const Route = createFileRoute('/api/public/zinipay/return')({ server: { handlers: { GET: ({ request }) => run(request) } } });
