import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { testZinipayConnection } from '@/lib/admin.functions';
import { Button } from '@/components/ui/button';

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
  useEffect(() => { if (nonce > 0) void run(); }, [nonce, run]);
  return <div className="space-y-3 rounded-lg border border-border/60 p-3">
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm font-medium">ZiniPay connection</p>
      <Button size="sm" variant="outline" disabled={busy} onClick={run}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Test connection</Button>
    </div>
    {state && <p className={`flex items-start gap-2 text-sm ${state.ok ? 'text-success' : 'text-destructive'}`}>
      {state.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}{state.message}
    </p>}
    {state?.testMode && <p className="text-xs text-warning">Test key only — customer checkout stays off until a live brand key is configured.</p>}
    {state && !state.testMode && state.ok && !state.enabled && <p className="text-xs text-muted-foreground">Checkout is switched off.</p>}
  </div>;
}