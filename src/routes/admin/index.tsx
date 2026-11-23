import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminOverview } from "@/lib/admin.functions";
import { AdminShell, AdminPanel, money } from "@/components/AdminShell";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  DollarSign,
  Eye,
  EyeOff,
  ReceiptText,
  ShoppingBag,
  TrendingUp,
  Wallet,
  Wifi,
} from "lucide-react";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Store Admin" },
      { name: "description", content: "Revenue, orders and catalogue overview for your storefront." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Dashboard — Store Admin" },
      { property: "og:description", content: "Live stats for your storefront." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OverviewPage,
});

const STATUS_STYLE: Record<string, string> = {
  completed: "bg-success/15 text-success",
  paid: "bg-success/15 text-success",
  pending: "bg-warning/15 text-warning",
  failed: "bg-destructive/15 text-destructive",
  cancelled: "bg-destructive/15 text-destructive",
};

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold capitalize ${
        STATUS_STYLE[status] ?? "bg-secondary text-muted-foreground"
      }`}
    >
      {status || "unknown"}
    </span>
  );
}

function OverviewPage() {
  const fetchOverview = useServerFn(getAdminOverview);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => fetchOverview(),
    refetchInterval: 30_000,
  });

  const stats = [
    { label: "Revenue", value: money(data?.revenue), icon: DollarSign, hint: "Paid & completed orders", tone: "bg-success/15 text-success" },
    { label: "Total orders", value: data?.totalOrders ?? 0, icon: ReceiptText, hint: "All time", tone: "bg-primary/15 text-primary" },
    { label: "Orders today", value: data?.ordersToday ?? 0, icon: ShoppingBag, hint: "Since midnight (BD time)", tone: "bg-primary/15 text-primary" },
    { label: "Today profit", value: data?.todayProfit == null ? "—" : money(data.todayProfit), icon: TrendingUp, hint: `${money(data?.todayRevenue)} income − ${data?.todayCost == null ? "unknown" : money(data.todayCost)} product cost${data?.todayEstimatedOrders ? " · estimated" : ""}`, tone: "bg-success/15 text-success" },
    { label: "Total product cost", value: data?.totalCost == null ? "—" : money(data.totalCost), icon: Wallet, hint: "Supplier + in-house · paid & completed", tone: "bg-warning/15 text-warning" },
    { label: "Total profit", value: data?.totalProfit == null ? "—" : money(data.totalProfit), icon: TrendingUp, hint: `Income minus product costs${data?.estimatedOrders ? " · estimated" : ""} · before gateway fees`, tone: "bg-success/15 text-success" },
    { label: "Pending payments", value: data?.pending ?? 0, icon: TrendingUp, hint: "Awaiting confirmation", tone: "bg-warning/15 text-warning" },
    { label: "Completed", value: data?.completed ?? 0, icon: CheckCircle2, hint: "Delivered orders", tone: "bg-success/15 text-success" },
    { label: "Total products", value: data?.products ?? 0, icon: Boxes, hint: "Supplier + in-house", tone: "bg-primary/15 text-primary" },
    { label: "Visible products", value: data?.visible ?? 0, icon: Eye, hint: "Shown in the store", tone: "bg-success/15 text-success" },
    { label: "Hidden products", value: data?.hidden ?? 0, icon: EyeOff, hint: "Hidden by you", tone: "bg-destructive/15 text-destructive" },
  ];

  const days = data?.days ?? [];
  const peak = Math.max(1, ...days.map((d) => d.revenue));

  const balanceLow =
    data?.qorixBalance && typeof data.qorixBalance.balance === "number" && data.qorixBalance.balance < 10;

  return (
    <AdminShell title="Dashboard" subtitle="Your reseller storefront at a glance">
      {isError && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <span>Could not load dashboard data.</span>
          <button onClick={() => void refetch()} className="font-bold underline underline-offset-4">
            Try again
          </button>
        </div>
      )}
      {data && !data.catalogueOk && (
        <div className="mb-5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          Catalogue error: {data.catalogueError ?? "Could not reach the supplier API."}
        </div>
      )}
      {data?.qorixBalanceError && (
        <div className="mb-5 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          API balance alert: {data.qorixBalanceError}
        </div>
      )}
      {data && (data.missingCosts > 0 || data.estimatedOrders > 0) && (
        <div className="mb-5 border-l-2 border-warning bg-warning/10 px-4 py-3 text-sm text-foreground">
          {data.missingCosts > 0 ? `${data.missingCosts} paid orders have unknown product cost; total cost and profit are unavailable. ` : ""}
          {data.estimatedOrders > 0 ? `${data.estimatedOrders} historical orders use current product costs, so profit is estimated. New orders save their own cost.` : ""}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {/* Bank-card style API balance card */}
        <div
          className="relative overflow-hidden rounded-2xl p-4 text-primary-foreground shadow-lg transition-transform duration-200 hover:-translate-y-0.5 lg:p-5"
          style={{
            background: balanceLow
              ? "linear-gradient(135deg, color-mix(in oklab, var(--destructive) 85%, black), color-mix(in oklab, var(--destructive) 60%, var(--primary)))"
              : "linear-gradient(135deg, color-mix(in oklab, var(--primary) 70%, black), var(--primary) 55%, color-mix(in oklab, var(--primary) 85%, white))",
            boxShadow: "0 18px 40px -22px color-mix(in oklab, var(--primary) 60%, transparent)",
          }}
        >
          {/* MasterCard-style overlapping circles */}
          <div className="pointer-events-none absolute -right-10 -top-14 size-40 rounded-full bg-primary-foreground/10" />
          <div className="pointer-events-none absolute -right-2 -top-6 size-28 rounded-full bg-primary-foreground/10" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-foreground/50 to-transparent" />

          <div className="relative">
            <div className="flex items-start justify-between gap-2">
              {/* EMV chip */}
              <div className="grid size-9 grid-cols-3 gap-px overflow-hidden rounded-md border border-primary-foreground/40 bg-gradient-to-br from-primary-foreground/40 to-primary-foreground/10 p-1">
                {[...Array(9)].map((_, i) => (
                  <span key={i} className="rounded-[1px] border border-primary-foreground/30" />
                ))}
              </div>
              <div className="flex flex-col items-end">
                <Wifi className="size-4 rotate-90 opacity-80" />
                <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] opacity-80">
                  Qorix Credit
                </span>
              </div>
            </div>

            <p className="mt-4 text-2xl font-extrabold tracking-tight tabular-nums drop-shadow-sm lg:text-3xl">
              {isLoading ? (
                <span className="inline-block h-7 w-24 animate-pulse rounded bg-primary-foreground/20" />
              ) : data?.qorixBalance ? (
                money(data.qorixBalance.balance)
              ) : (
                "—"
              )}
            </p>
            <p className="mt-1 flex items-center gap-1 text-[11px] opacity-90">
              {balanceLow && <AlertTriangle className="size-3" />}
              {balanceLow ? "Balance is low — top up soon" : "Available supplier balance"}
            </p>

            <div className="mt-4 flex items-end justify-between gap-2">
              <div>
                <p className="text-[9px] uppercase tracking-[0.16em] opacity-70">Card holder</p>
                <p className="text-xs font-bold tracking-wider">LOVABLECREDIT</p>
              </div>
              <Wallet className="size-5 opacity-70" />
            </div>
          </div>
        </div>

        {stats.map((s) => (
          <div
            key={s.label}
            className="admin-panel group relative overflow-hidden rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg lg:p-5"
          >
            <div
              className="absolute inset-x-0 top-0 h-1 opacity-70"
              style={{
                background:
                  "linear-gradient(90deg, color-mix(in oklab, var(--primary) 80%, transparent), transparent)",
              }}
            />
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-medium text-muted-foreground">{s.label}</p>
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110 ${s.tone}`}
              >
                <s.icon className="size-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight tabular-nums lg:text-3xl">
              {isLoading ? <span className="inline-block h-7 w-20 animate-pulse rounded bg-secondary" /> : s.value}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="size-1 rounded-full bg-primary/60" />
              {s.hint}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        <AdminPanel title="Last 7 days">
          {isLoading ? (
            <div className="h-40 animate-pulse rounded-xl bg-secondary/60" />
          ) : days.every((d) => d.orders === 0) ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No orders in the last 7 days yet.</p>
          ) : (
            <div className="flex h-40 items-end gap-2">
              {days.map((d) => (
                <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                  <div
                    title={`${d.day}: ${money(d.revenue)} · ${d.orders} orders`}
                    className="w-full rounded-t-md bg-primary/80 transition-colors hover:bg-primary"
                    style={{ height: `${Math.max(4, (d.revenue / peak) * 120)}px` }}
                  />
                  <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                    {d.day.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </AdminPanel>

        <AdminPanel
          title="Recent orders"
          action={
            <Link to="/admin/orders" className="text-xs font-bold text-primary hover:underline">
              View all
            </Link>
          }
        >
          {isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-11 animate-pulse rounded-lg bg-secondary/60" />
              ))}
            </div>
          ) : (data?.recentOrders.length ?? 0) === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {data?.recentOrders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{o.product || o.orderNo}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {o.orderNo}
                      {o.email ? ` · ${o.email}` : ""}
                      {o.method ? ` · ${o.method}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums">{money(o.total)}</span>
                  <StatusPill status={o.status} />
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>
      </div>
    </AdminShell>
  );
}
