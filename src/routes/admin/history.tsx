import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { listAdminOrders, type AdminOrder } from "@/lib/admin.functions";
import { AdminShell, AdminPanel, money } from "@/components/AdminShell";
import { Search } from "lucide-react";

export const Route = createFileRoute("/admin/history")({
  head: () => ({
    meta: [
      { title: "Payment History — Store Admin" },
      { name: "description", content: "Amount received for every order and exactly when it was paid." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Payment History — Store Admin" },
      { property: "og:description", content: "Received payments per order with date and time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoryPage,
});

const RECEIVED = new Set(["paid", "completed"]);

function fmt(d: string | null) {
  if (!d) return "—";
  const t = new Date(d);
  return Number.isNaN(t.getTime())
    ? "—"
    : t.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function HistoryPage() {
  const fetchOrders = useServerFn(listAdminOrders);
  const { data, isLoading } = useQuery({ queryKey: ["admin-orders"], queryFn: () => fetchOrders() });
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data ?? [])
      .filter((r: AdminOrder) => RECEIVED.has(r.status))
      .filter((r) =>
        !term ||
        [r.order_no, r.product_name, r.customer_email, r.payment_method, r.txid]
          .join(" ")
          .toLowerCase()
          .includes(term),
      )
      .sort((a, b) => Date.parse(b.paid_at ?? b.created_at) - Date.parse(a.paid_at ?? a.created_at));
  }, [data, q]);

  const total = rows.reduce((s, r) => s + Number(r.total || 0), 0);

  return (
    <AdminShell title="Payment history" subtitle="How much each order paid and when">
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total received</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{money(total)}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Paid orders</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{rows.length}</p>
        </div>
      </div>
      <AdminPanel
        title={`${rows.length} payments`}
        action={
          <label className="flex w-full items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 sm:w-auto">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search payments…"
              className="w-full min-w-0 bg-transparent text-sm outline-none sm:w-56"
            />
          </label>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments received yet.</p>
        ) : (
          <>
            <div className="grid gap-3 md:hidden">
              {rows.map((r) => (
                <article key={r.id} className="rounded-lg border border-border/70 bg-background/60 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold">{r.order_no}</p>
                      <p className="mt-1 break-words text-sm">{r.product_name} ×{r.quantity || 1}</p>
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums text-success">{money(r.total)}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    <span>{fmt(r.paid_at ?? r.created_at)}</span>
                    <span>{r.payment_method || "—"}</span>
                  </div>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-border/70 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3">Paid at</th>
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Transaction</th>
                    <th className="py-2 text-right">Received</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-border/40">
                      <td className="py-2.5 pr-3 text-xs whitespace-nowrap">{fmt(r.paid_at ?? r.created_at)}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{r.order_no}</td>
                      <td className="py-2.5 pr-3">
                        <span className="block max-w-[200px] truncate">{r.product_name}</span>
                        <span className="text-xs text-muted-foreground">×{r.quantity || 1}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{r.customer_email || "—"}</td>
                      <td className="py-2.5 pr-3 text-xs">{r.payment_method || "—"}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs">
                        <span className="block max-w-[140px] truncate">{r.txid || "—"}</span>
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums text-success">{money(r.total)}</td>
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
