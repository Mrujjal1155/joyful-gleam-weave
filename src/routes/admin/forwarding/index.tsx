import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { fwdOverview } from "@/lib/forwarding/admin.functions";
import { StatusBadge, bdt, when } from "@/components/forwarding/bits";

export const Route = createFileRoute("/admin/forwarding/")({
  head: () => ({
    meta: [
      { title: "EPS Payment Forwarding — Store Admin" },
      { name: "description", content: "Overview of payments forwarded to EPS on behalf of connected websites." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "EPS Payment Forwarding — Store Admin" },
      { property: "og:description", content: "Forwarded payment overview." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ForwardingOverview,
});

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="admin-panel rounded-xl p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight">{value}</p>
    </div>
  );
}

function ForwardingOverview() {
  const load = useServerFn(fwdOverview);
  const { data, isLoading } = useQuery({ queryKey: ["fwd-overview"], queryFn: () => load() });

  return (
    <AdminShell title="EPS Payment Forwarding" subtitle="Central gateway for your connected websites">
      {isLoading || !data ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Total websites" value={data.totalWebsites} />
            <Stat label="Active websites" value={data.activeWebsites} />
            <Stat label="Forwarded transactions" value={data.totalTransactions} />
            <Stat label="Successful payments" value={data.success} />
            <Stat label="Pending payments" value={data.pending} />
            <Stat label="Failed payments" value={data.failed} />
            <Stat label="Total settled amount" value={bdt(data.totalAmount)} />
          </div>

          <AdminPanel title="Recent forwarded transactions">
            <div className="grid gap-3 md:hidden">
              {data.recent.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">No forwarded payments yet.</p> : null}
              {data.recent.map((r) => (
                <article key={r.id} className="rounded-lg border border-border/70 bg-background/60 p-3 text-sm">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{r.website_code}</p><p className="break-all text-xs text-muted-foreground">{r.order_id}</p></div><StatusBadge status={r.status} /></div>
                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border/60 pt-3"><span><p className="text-xs text-muted-foreground">Amount</p><p className="font-semibold">{bdt(r.amount)}</p></span><span><p className="text-xs text-muted-foreground">Date</p><p className="text-xs">{when(r.created_at)}</p></span></div>
                  <p className="mt-2 break-all font-mono text-xs text-muted-foreground">EPS: {r.eps_transaction_id ?? "—"}</p>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[46rem] text-sm">
                <thead className="text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2">Website</th>
                    <th>Order ID</th>
                    <th>Amount</th>
                    <th>EPS transaction</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-muted-foreground">
                        No forwarded payments yet.
                      </td>
                    </tr>
                  )}
                  {data.recent.map((r) => (
                    <tr key={r.id} className="border-t border-border/60">
                      <td className="py-2 font-semibold">{r.website_code}</td>
                      <td>{r.order_id}</td>
                      <td>{bdt(r.amount)}</td>
                      <td className="font-mono text-xs">{r.eps_transaction_id ?? "—"}</td>
                      <td>
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="whitespace-nowrap text-xs text-muted-foreground">{when(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminPanel>
        </div>
      )}
    </AdminShell>
  );
}
