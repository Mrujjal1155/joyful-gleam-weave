import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { testPaykoriConnection } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";

/** Live Pay Kori connection check — runs automatically after every save. */
export function PaykoriTestCard({ nonce }: { nonce: number }) {
  const test = useServerFn(testPaykoriConnection);
  const [state, setState] = useState<{ ok: boolean; message: string; enabled: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      setState(await test());
    } catch (e) {
      setState({ ok: false, enabled: false, message: e instanceof Error ? e.message : "Test failed" });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (nonce > 0) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  return (
    <div className="space-y-2 rounded-lg border border-border/60 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">Connection status</p>
        <Button size="sm" variant="outline" onClick={run} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Test connection
        </Button>
      </div>
      {state ? (
        <p className={`flex items-center gap-2 text-sm ${state.ok ? "text-success" : "text-destructive"}`}>
          {state.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          {state.message}
          {state.ok && !state.enabled ? " (checkout switch is off)" : ""}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Save settings to check automatically, or press Test connection.</p>
      )}
    </div>
  );
}
