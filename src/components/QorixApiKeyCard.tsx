import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { checkQorixApiKey, saveQorixApiKey } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";

/** Supplier (Qorix) API key: saved server-side, never returned in full to the browser. */
export function QorixApiKeyCard() {
  const qc = useQueryClient();
  const check = useServerFn(checkQorixApiKey);
  const save = useServerFn(saveQorixApiKey);

  const { data: status, isFetching } = useQuery({ queryKey: ["qorix-api-key"], queryFn: () => check() });
  const [apiKey, setApiKey] = useState("");

  const mut = useMutation({
    mutationFn: () => save({ data: { apiKey } }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(res.message);
        setApiKey("");
        void qc.invalidateQueries({ queryKey: ["qorix-api-key"] });
        void qc.invalidateQueries({ queryKey: ["admin-dashboard"] });
      } else {
        toast.error(res.message);
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save the API key"),
  });

  const connected = !!status?.ok;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          {connected ? (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
          ) : (
            <AlertTriangle className="size-4 shrink-0 text-amber-500" />
          )}
          <span className="min-w-0">
            {connected
              ? `Connected ${status?.masked ? `(${status.masked})` : ""}${
                  status?.balance != null ? ` — balance ${status.currency} ${status.balance}` : ""
                }`
              : status?.message || "Not connected"}
          </span>
        </div>
        <Button
          size="sm"
          variant="ghost"
          disabled={isFetching}
          onClick={() => qc.invalidateQueries({ queryKey: ["qorix-api-key"] })}
        >
          <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="qorix-key">Supplier API key</Label>
        <Input
          id="qorix-key"
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Paste the API key"
        />
        <p className="text-xs text-muted-foreground">
          Used to load products, prices and to place supplier orders. It is verified before saving.
        </p>
      </div>

      <Button onClick={() => mut.mutate()} disabled={mut.isPending || apiKey.trim().length < 8}>
        {mut.isPending ? "Verifying…" : "Save & verify key"}
      </Button>
    </div>
  );
}
