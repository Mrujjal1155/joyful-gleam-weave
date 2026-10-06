import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { CheckCircle2, Copy, Loader2, XCircle } from 'lucide-react';
import { testZinipayConnection } from '@/lib/admin.functions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { productionUrlFor } from '@/lib/site-url';
import { toast } from 'sonner';

export function ZinipayTestCard({ nonce }: { nonce: number }) {
  const test = useServerFn(testZinipayConnection);
  const [state, setState] = useState<{ ok: boolean; message: string; enabled: boolean; testMode?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async () => {
    setBusy(true);
    try { setState(await test()); }
    catch { setState({ ok: false, enabled: false, message: 'Connection test failed. Please try again.' }); }
    finally { setBusy(false); }
  }, [test]);
  useEffect(() => { void run(); }, [nonce, run]);
  const webhookUrl = productionUrlFor('/api/public/zinipay/webhook');
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); toast.success('Copied'); }
    catch { toast.error('Could not copy. Select and copy the text manually.'); }
  }
  return <div className="space-y-4">
    <div className="space-y-2">
      <Label htmlFor="zinipay-secret-name">API key — secure project setting</Label>
      <div className="flex items-center gap-2">
        <Input id="zinipay-secret-name" value="ZINIPAY_API_KEY" readOnly />
        <Button type="button" size="icon" variant="outline" aria-label="Copy API key setting name" title="Copy API key setting name" onClick={() => copy('ZINIPAY_API_KEY')}><Copy className="h-4 w-4" /></Button>
      </div>
      <p className="text-xs text-muted-foreground">Live site (lovablecredit.com): Cloudflare → Workers &amp; Pages → joyful-gleam-weave → Settings → Variables and Secrets → Add → Type: Secret → Name: ZINIPAY_API_KEY → paste your live brand key → Deploy. Then press "Test connection". For security, the key is never stored in the admin panel or database.</p>
    </div>
    <div className="space-y-2">
      <Label htmlFor="zinipay-webhook-url">Webhook URL</Label>
      <div className="flex items-center gap-2">
        <Input id="zinipay-webhook-url" value={webhookUrl} readOnly className="min-w-0 text-xs" />
        <Button type="button" size="icon" variant="outline" aria-label="Copy webhook URL" title="Copy webhook URL" onClick={() => copy(webhookUrl)}><Copy className="h-4 w-4" /></Button>
      </div>
      <p className="text-xs text-muted-foreground">Use this URL in your ZiniPay dashboard.</p>
    </div>
    <div className="space-y-3 border-t border-border/60 pt-3">
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm font-medium">ZiniPay connection</p>
      <Button size="sm" variant="outline" disabled={busy} onClick={run}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Test connection</Button>
    </div>
    {state && <p className={`flex items-start gap-2 text-sm ${state.ok ? 'text-success' : 'text-destructive'}`}>
      {state.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}{state.message}
    </p>}
    {state?.testMode && <p className="text-xs text-warning">Test key only — customer checkout stays off until a live brand key is configured.</p>}
    {state && !state.testMode && state.ok && !state.enabled && <p className="text-xs text-muted-foreground">Checkout is switched off.</p>}
    </div>
   </div>;
}