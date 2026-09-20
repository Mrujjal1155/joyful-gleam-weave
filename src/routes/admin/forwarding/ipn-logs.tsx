import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { StatusBadge, bdt, when } from "@/components/forwarding/bits";
import { fwdListIpnLogs } from "@/lib/forwarding/admin.functions";

export const Route = createFileRoute("/admin/forwarding/ipn-logs")({
  head: () => ({
    meta: [
      { title: "IPN Logs — EPS Forwarding" },
      { name: "description", content: "Decrypted EPS instant payment notifications received on the approved domain." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "IPN Logs — EPS Forwarding" },
      { property: "og:description", content: "EPS IPN audit trail." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: IpnLogsPage,
});

function IpnLogsPage() {
  const load = useServerFn(fwdListIpnLogs);
  const { data, isLoading } = useQuery({ queryKey: ["fwd-ipn-logs"], queryFn: () => load() });
  const [open, setOpen] = useState<string | null>(null);

  return (
    <AdminShell title="IPN Logs" subtitle="Every EPS notification received, decrypted and audited">
      <AdminPanel title="Received IPNs">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (data?.logs ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No IPN received yet.</p>
        ) : (
          <div className="space-y-2">
            {(data?.logs ?? []).map((l) => (
              <div key={l.id} className="rounded-xl border border-border/70 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">{when(l.created_at)}</span>
                  <span className="font-mono text-xs">{l.merchant_transaction_id ?? "—"}</span>
                  <span className="font-mono text-xs text-muted-foreground">{l.eps_transaction_id ?? "—"}</span>
                  <span>{l.amount === null ? "" : bdt(l.amount)}</span>
                  <StatusBadge status={l.processing_status} />
                  {l.website_code && <span className="text-xs font-semibold">{l.website_code}</span>}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    onClick={() => setOpen(open === l.id ? null : l.id)}
                  >
                    {open === l.id ? "Hide data" : "View data"}
                  </Button>
                </div>
                {l.error && <p className="mt-1 text-xs text-destructive">{l.error}</p>}
                {open === l.id && (
                  <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-secondary p-3 text-xs">
                    {l.decrypted ?? "No decrypted data stored."}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </AdminPanel>
    </AdminShell>
  );
}
