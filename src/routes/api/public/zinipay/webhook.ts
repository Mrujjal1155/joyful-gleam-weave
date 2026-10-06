import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
const schema = z.object({ invoice_id: z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/) });
async function receive(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > 2048) return new Response('Payload too large', { status: 413 });
  let payload: unknown;
  if (request.method === 'GET') payload = Object.fromEntries(new URL(request.url).searchParams);
  else {
    const text = await request.text();
    if (text.length > 2048) return new Response('Payload too large', { status: 413 });
    try { payload = JSON.parse(text); } catch { return new Response('Bad request', { status: 400 }); }
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) return new Response('Bad request', { status: 400 });
  // Unsigned notification is only a hint; settlement re-verifies with ZiniPay.
  const { settleZinipay } = await import('@/lib/payments/zinipay-settle.server');
  const result = await settleZinipay(parsed.data.invoice_id).catch(() => ({ ok: false }));
  return Response.json({ received: true, settled: result.ok }, { headers: { 'Cache-Control': 'no-store' } });
}
export const Route = createFileRoute('/api/public/zinipay/webhook')({ server: { handlers: { GET: ({ request }) => receive(request), POST: ({ request }) => receive(request) } } });
