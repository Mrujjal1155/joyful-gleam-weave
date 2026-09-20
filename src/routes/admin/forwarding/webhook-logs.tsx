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
          <>
          <div className="grid gap-3 md:hidden">
            {(data?.logs ?? []).map((l) => (
              <article key={l.id} className="rounded-lg border border-border/70 bg-background/60 p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="font-semibold">{l.website_code}</p><p className="break-all text-xs text-muted-foreground">{l.order_id ?? "—"}</p></div>
                  <StatusBadge status={l.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3 text-xs">
                  <span><dt className="text-muted-foreground">Event</dt><dd className="break-words">{l.event}</dd></span>
                  <span><dt className="text-muted-foreground">HTTP</dt><dd>{l.http_status ?? "—"}</dd></span>
                  <span><dt className="text-muted-foreground">Attempt</dt><dd>{l.attempt}/{l.max_attempts}</dd></span>
                  <span><dt className="text-muted-foreground">Created</dt><dd>{when(l.created_at)}</dd></span>
                </dl>
                {l.response ? <p className="mt-2 break-words text-xs text-muted-foreground">{l.response}</p> : null}
                {l.status !== "delivered" && (
                  <Button className="mt-3 w-full" size="sm" variant="outline" onClick={async () => { const r = await retry({ data: { id: l.id } }); toast[r.ok ? "success" : "error"](r.ok ? "Webhook delivered" : `Delivery failed (${r.httpStatus ?? "no response"})`); void qc.invalidateQueries({ queryKey: ["fwd-webhook-logs"] }); }}>Retry</Button>
                )}
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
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
          </>
        )}
      </AdminPanel>
    </AdminShell>
  );
}
