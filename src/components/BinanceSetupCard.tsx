import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { checkBinanceStatus, saveBinanceKeys } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";

/**
 * Binance API keys are used to auto-verify Binance Pay and USDT deposits.
 * The secret is stored server-side only and never returned to the browser.
 */
export function BinanceSetupCard() {
  const qc = useQueryClient();
  const check = useServerFn(checkBinanceStatus);
  const save = useServerFn(saveBinanceKeys);

  const { data: status, isFetching } = useQuery({ queryKey: ["binance-status"], queryFn: () => check() });

  const [apiKey, setApiKey] = useState("");
  const [secretKey, setSecretKey] = useState("");

  const mut = useMutation({
    mutationFn: () => save({ data: { apiKey, secretKey } }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(res.message);
        setApiKey("");
        setSecretKey("");
        void qc.invalidateQueries({ queryKey: ["binance-status"] });
      } else {
        toast.error(res.message);
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save keys"),
  });

  const connected = !!status?.ok;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2">
        <div className="flex items-center gap-2 text-sm">
          {connected ? (
            <CheckCircle2 className="size-4 text-emerald-500" />
          ) : (
            <AlertTriangle className="size-4 text-amber-500" />
          )}
          <span>
            {connected ? "Binance connected — payments verify automatically." : status?.message || "Not connected"}
          </span>
        </div>
        <Button
          size="sm"
          variant="ghost"
          disabled={isFetching}
          onClick={() => qc.invalidateQueries({ queryKey: ["binance-status"] })}
        >
          <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="binance-key">API Key</Label>
          <Input id="binance-key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste API key" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="binance-secret">Secret Key</Label>
          <Input
            id="binance-secret"
            type="password"
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            placeholder="Paste secret key"
          />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Create a read-only API key in Binance (enable “Reading” only, no trading or withdrawals).
      </p>

      <Button onClick={() => mut.mutate()} disabled={mut.isPending || !apiKey || !secretKey}>
        {mut.isPending ? "Verifying…" : "Save & verify keys"}
      </Button>
    </div>
  );
}
