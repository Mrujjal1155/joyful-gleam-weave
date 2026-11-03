import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Copy, Loader2, XCircle } from "lucide-react";
import { saveQuickCashCredentials, testQuickCashConnection } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { productionUrlFor } from "@/lib/site-url";
import { toast } from "sonner";

type State = { ok: boolean; message: string; enabled: boolean; testMode?: boolean; keyHint?: string; secretHint?: string; webhookHint?: string };

export function QuickCashCard({ nonce }: { nonce: number }) {
  const test = useServerFn(testQuickCashConnection);
  const save = useServerFn(saveQuickCashCredentials);
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pk, setPk] = useState("");
  const [sk, setSk] = useState("");
  const [wh, setWh] = useState("");

  const run = useCallback(async () => {
    setBusy(true);
    try { setState(await test()); }
    catch { setState({ ok: false, enabled: false, message: "Connection test failed. Please try again." }); }
    finally { setBusy(false); }
  }, [test]);
  useEffect(() => { void run(); }, [nonce, run]);

  const webhookUrl = productionUrlFor("/api/public/quickcash/webhook");
  async function copy(v: string) {
    try { await navigator.clipboard.writeText(v); toast.success("Copied"); }
    catch { toast.error("Could not copy. Select and copy the text manually."); }
  }
  async function onSave() {
    const data = { publicKey: pk.trim() || undefined, apiSecret: sk.trim() || undefined, webhookSecret: wh.trim() || undefined };
    if (!data.publicKey && !data.apiSecret && !data.webhookSecret) { toast.error("Enter at least one key."); return; }
    setSaving(true);
    try {
      await save({ data });
      setPk(""); setSk(""); setWh("");
      toast.success("Quick Cash keys saved");
      await run();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the keys.");
    } finally { setSaving(false); }
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, hint: string | undefined, ph: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="password" autoComplete="off" value={value} onChange={(e) => set(e.target.value)}
        placeholder={hint ? `Saved ${hint} — paste a new value to replace` : ph} />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3">
        {field("qc-pk", "Public API key", pk, setPk, state?.keyHint, "pk_live_…")}
        {field("qc-sk", "API secret", sk, setSk, state?.secretHint, "sk_live_…")}
        {field("qc-wh", "Webhook secret (optional)", wh, setWh, state?.webhookHint, "Webhook signing secret — if blank, API secret is used")}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={onSave} disabled={saving || (!pk.trim() && !sk.trim() && !wh.trim())}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save keys
          </Button>
          <p className="text-xs text-muted-foreground">Keys are stored in a locked server-only vault and never shown again in full.</p>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="qc-webhook-url">Webhook (callback) URL</Label>
        <div className="flex items-center gap-2">
          <Input id="qc-webhook-url" value={webhookUrl} readOnly className="min-w-0 text-xs" />
          <Button type="button" size="icon" variant="outline" aria-label="Copy webhook URL" onClick={() => copy(webhookUrl)}><Copy className="h-4 w-4" /></Button>
        </div>
        <p className="text-xs text-muted-foreground">Sent automatically with every payment; you can also add it in the QuickCash dashboard.</p>
      </div>
      <div className="space-y-3 border-t border-border/60 pt-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium">Quick Cash status</p>
          <Button size="sm" variant="outline" disabled={busy} onClick={run}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Test connection</Button>
        </div>
        {state && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${state.ok && state.enabled ? "bg-success/15 text-success" : state.ok ? "bg-warning/15 text-warning" : "bg-destructive/15 text-destructive"}`}>
              {state.ok && state.enabled ? "Active" : state.ok ? "Connected — not enabled" : "Problem"}
            </span>
          </div>
        )}
        {state && (
          <p className={`flex items-start gap-2 text-sm ${state.ok ? "text-success" : "text-destructive"}`}>
            {state.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}{state.message}
          </p>
        )}
        {state?.testMode && <p className="text-xs text-warning">Test key (pk_test_) — customer checkout stays off until live keys are saved.</p>}
        {state && !state.testMode && state.ok && !state.enabled && <p className="text-xs text-muted-foreground">Keys work. Turn on "Enable Quick Cash checkout" above and press Save to show it to customers.</p>}
      </div>
    </div>
  );
}
