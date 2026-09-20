import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { StatusBadge, when } from "@/components/forwarding/bits";
import { fwdListWebhookLogs, fwdRetryWebhook } from "@/lib/forwarding/admin.functions";

export const Route = createFileRoute("/admin/forwarding/webhook-logs")({
  head: () => ({
    meta: [
      { title: "Webhook Logs — EPS Forwarding" },
      { name: "description", content: "Signed webhook deliveries sent back to connected websites, with retries." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Webhook Logs — EPS Forwarding" },
      { property: "og:description", content: "Webhook delivery audit trail." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WebhookLogsPage,
});

function WebhookLogsPage() {
  const qc = useQueryClient();
  const load = useServerFn(fwdListWebhookLogs);
  const retry = useServerFn(fwdRetryWebhook);
  const { data, isLoading } = useQuery({ queryKey: ["fwd-webhook-logs"], queryFn: () => load() });

  return (
    <AdminShell title="Webhook Logs" subtitle="Signed delivery of verified payment results">
      <AdminPanel title="Deliveries">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (data?.logs ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No webhook sent yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[58rem] text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2">Website</th>
                  <th>Order ID</th>
                  <th>Event</th>
                  <th>HTTP</th>
                  <th>Attempt</th>
                  <th>Status</th>
                  <th>Next retry</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(data?.logs ?? []).map((l) => (
                  <tr key={l.id} className="border-t border-border/60 align-top">
                    <td className="py-2 font-semibold">{l.website_code}</td>
                    <td>{l.order_id ?? "—"}</td>
                    <td className="text-xs">{l.event}</td>
                    <td>{l.http_status ?? "—"}</td>
                    <td>
                      {l.attempt}/{l.max_attempts}
                    </td>
                    <td>
                      <StatusBadge status={l.status} />
                      {l.response && (
                        <p className="mt-1 max-w-[16rem] truncate text-[0.7rem] text-muted-foreground">{l.response}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs text-muted-foreground">{when(l.next_retry_at)}</td>
                    <td className="whitespace-nowrap text-xs text-muted-foreground">{when(l.created_at)}</td>
                    <td>
                      {l.status !== "delivered" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            const r = await retry({ data: { id: l.id } });
                            toast[r.ok ? "success" : "error"](
                              r.ok ? "Webhook delivered" : `Delivery failed (${r.httpStatus ?? "no response"})`,
                            );
                            void qc.invalidateQueries({ queryKey: ["fwd-webhook-logs"] });
                          }}
                        >
                          Retry
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanel>
    </AdminShell>
  );
}
