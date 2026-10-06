import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { CheckCircle2, Copy, Loader2, XCircle } from 'lucide-react';
import { saveZinipayApiKey, testZinipayConnection } from '@/lib/admin.functions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { productionUrlFor } from '@/lib/site-url';
import { toast } from 'sonner';

type TestState = { ok: boolean; message: string; enabled: boolean; testMode?: boolean; keyHint?: string };

export function ZinipayTestCard({ nonce }: { nonce: number }) {
  const test = useServerFn(testZinipayConnection);
  const saveKey = useServerFn(saveZinipayApiKey);
  const [state, setState] = useState<TestState | null>(null);
  const [busy, setBusy] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [saving, setSaving] = useState(false);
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
  async function onSaveKey() {
    const value = keyInput.trim();
    if (value.length < 8) { toast.error('Enter the full ZiniPay API key.'); return; }
    setSaving(true);
    try {
      await saveKey({ data: { apiKey: value } });
      setKeyInput('');
      toast.success('ZiniPay API key saved');
      await run();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the API key.');
    } finally { setSaving(false); }
  }
  return <div className="space-y-4">
    <div className="space-y-2">
      <Label htmlFor="zinipay-api-key">ZiniPay API key</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="zinipay-api-key"
          type="password"
          autoComplete="off"
          placeholder={state?.keyHint ? `Saved key ${state.keyHint} — paste a new key to replace` : 'Paste your ZiniPay live brand API key'}
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          className="min-w-0"
        />
        <Button type="button" onClick={onSaveKey} disabled={saving || !keyInput.trim()}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save API key
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {state?.keyHint ? `Current key: ${state.keyHint}. ` : 'No key saved yet. '}
        The key is stored in a locked server-only vault and is never shown again in full.
      </p>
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
      {state?.testMode && <p className="text-xs text-warning">Test key only — customer checkout stays off until a live brand key is saved.</p>}
      {state && !state.testMode && state.ok && !state.enabled && <p className="text-xs text-muted-foreground">Key works. Turn on "Enable ZiniPay checkout" above and press Save to show it to customers.</p>}
    </div>
  </div>;
}
