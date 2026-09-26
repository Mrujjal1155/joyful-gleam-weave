import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminSecurityInfo, saveBotSettings } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";

/**
 * Shows the admin's current IP and lets them add it to the allowlist with one
 * click, so they don't lock themselves out by typing it wrong.
 */
export function AdminSecurityCard({ values, set }: { values: Record<string, string>; set: (k: string, v: string) => void }) {
  const qc = useQueryClient();
  const fetchInfo = useServerFn(getAdminSecurityInfo);
  const save = useServerFn(saveBotSettings);
  const { data } = useQuery({ queryKey: ["admin-security-info"], queryFn: () => fetchInfo() });
  const [busy, setBusy] = useState(false);
  const ip = data?.ip ?? "";

  async function addCurrentIp() {
    if (!ip) return;
    const current = (values["admin_allowed_ips"] ?? "")
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (current.includes(ip)) {
      toast.info("Your current IP is already in the list");
      return;
    }
    const next = [...current, ip].join(",");
    set("admin_allowed_ips", next);
    setBusy(true);
    try {
      await save({ data: { values: { admin_allowed_ips: next } } });
      toast.success(`Added ${ip} to the allowed list`);
      void qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-border/60 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="space-y-1 text-sm">
          <p>
            Your current IP: <span className="font-mono font-medium">{ip || "unknown"}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            The IP list only takes effect once it has at least one entry. Add your own IP first —
            otherwise you will lock yourself out. If you ever get locked out (e.g. your IP changes),
            use the recovery link page at <span className="font-mono">/admin/unlock</span> — a
            one-time link is emailed to the recovery address below.
          </p>
        </div>
      </div>
      <Button size="sm" variant="outline" onClick={addCurrentIp} disabled={busy || !ip}>
        Add my current IP
      </Button>
    </div>
  );
}
