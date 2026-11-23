import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getAnalytics } from "@/lib/admin.functions";
import { AdminShell, AdminPanel, money } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { bangladeshDayStart } from "@/lib/order-profit";

export const Route = createFileRoute("/admin/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — Store Admin" },
      {
        name: "description",
        content: "Revenue, cost, profit and order analytics for your storefront.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Analytics — Store Admin" },
      { property: "og:description", content: "Income and expense analytics for your store." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnalyticsPage,
});

type PresetId = "today" | "24h" | "7d" | "30d" | "month" | "year" | "custom";

const PRESETS: Array<{ id: PresetId; label: string }> = [
  { id: "today", label: "Today" },
  { id: "24h", label: "Last 24h" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "month", label: "This month" },
  { id: "year", label: "1 year" },
  { id: "custom", label: "Custom" },
];

function rangeFor(preset: PresetId, customFrom: string, customTo: string) {
  const now = new Date();
  const start = new Date(bangladeshDayStart(now.getTime()));
  switch (preset) {
    case "today":
      break;
    case "24h":
      start.setTime(now.getTime() - 24 * 3600_000);
      break;
    case "7d":
      start.setTime(start.getTime() - 6 * 86_400_000);
      break;
    case "30d":
      start.setTime(start.getTime() - 29 * 86_400_000);
      break;
    case "month":
      start.setTime(Date.parse(`${new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 7)}-01T00:00:00+06:00`));
      break;
    case "year":
      start.setUTCFullYear(start.getUTCFullYear() - 1);
      break;
    case "custom": {
      const f = customFrom ? new Date(`${customFrom}T00:00:00+06:00`) : new Date(start.getTime() - 6 * 86_400_000);
      const t = customTo ? new Date(`${customTo}T23:59:59.999+06:00`) : now;
      return { from: f.toISOString(), to: t.toISOString() };
    }
  }
  return { from: start.toISOString(), to: now.toISOString() };
}

function pct(current: number, previous: number) {
  if (!previous) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

function Delta({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold ${up ? "text-success" : "text-destructive"}`}
    >
      {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

function AnalyticsPage() {
  const fetchAnalytics = useServerFn(getAnalytics);
  const [preset, setPreset] = useState<PresetId>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const range = useMemo(() => rangeFor(preset, customFrom, customTo), [preset, customFrom, customTo]);

  const { data, isFetching } = useQuery({
    queryKey: ["admin-analytics", range.from, range.to],
    queryFn: () => fetchAnalytics({ data: range }),
  });

  const t = data?.totals;

  const cards = [
    { label: "Revenue (income)", value: money(t?.revenue), delta: pct(t?.revenue ?? 0, data?.previous.revenue ?? 0) },
    { label: "Cost (supplier + in-house)", value: t?.cost == null ? "—" : money(t.cost) },
    { label: "Profit", value: t?.profit == null ? "—" : money(t.profit), ...(t?.profit != null && data?.previous.profit != null ? { delta: pct(t.profit, data.previous.profit) } : {}) },
    { label: "Paid orders", value: t?.paidOrders ?? 0, delta: pct(t?.paidOrders ?? 0, data?.previous.paidOrders ?? 0) },
    { label: "All orders", value: t?.orders ?? 0, delta: pct(t?.orders ?? 0, data?.previous.orders ?? 0) },
    { label: "Average order", value: money(t?.aov) },
    { label: "Units sold", value: t?.units ?? 0 },
    { label: "Paid conversion", value: `${(t?.conversion ?? 0).toFixed(1)}%` },
  ];

  const chartData = (data?.series ?? []).map((p) => ({
    ...p,
    label: p.bucket.length === 13 + 3 ? p.bucket.slice(11) : p.bucket,
  }));

  return (
    <AdminShell title="Analytics" subtitle="Income, cost and profit across any time range">
      <div className="space-y-5">
        <AdminPanel title="Time range">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={preset === p.id ? "default" : "outline"}
                onClick={() => setPreset(p.id)}
              >
                {p.label}
              </Button>
            ))}
          </div>
          {preset === "custom" && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:max-w-md">
              <div>
                <Label htmlFor="from">From</Label>
                <Input id="from" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="to">To</Label>
                <Input id="to" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
              </div>
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Paid & completed orders · Bangladesh payment dates · product cost × quantity · before gateway fees.
            {data?.estimatedOrders ? ` ${data.estimatedOrders} historical orders use current costs (estimated).` : ""}
            {data?.missingCosts ? ` ${data.missingCosts} orders have unknown costs; profit is unavailable.` : ""}
            {isFetching && " Updating…"}
          </p>
        </AdminPanel>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {cards.map((c) => (
            <div key={c.label} className="admin-panel rounded-2xl p-4 lg:p-5">
              <p className="truncate text-sm text-muted-foreground">{c.label}</p>
              <p className="mt-2 text-2xl font-extrabold tracking-tight tabular-nums">{c.value}</p>
              {typeof c.delta === "number" && (
                <p className="mt-1">
                  <Delta value={c.delta} /> <span className="text-xs text-muted-foreground">vs previous</span>
                </p>
              )}
            </div>
          ))}
        </div>

        <AdminPanel title="Revenue & profit over time">
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                <YAxis tick={{ fontSize: 11 }} width={52} />
                <Tooltip
                  formatter={(value: number, name) => [money(value), String(name)]}
                  contentStyle={{ fontSize: 12, borderRadius: 12 }}
                />
                <Area type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" fill="url(#rev)" name="Revenue" />
                <Area
                  type="monotone"
                  dataKey="profit"
                  stroke="hsl(var(--success))"
                  fill="transparent"
                  name="Profit"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </AdminPanel>

        <div className="grid gap-4 xl:grid-cols-2">
          <AdminPanel title="Top products">
            <Table
              head={["Product", "Units", "Revenue", "Cost", "Profit"]}
              rows={(data?.topProducts ?? []).map((p) => [p.name, String(p.units), money(p.revenue), p.cost == null ? "—" : money(p.cost), p.profit == null ? "—" : money(p.profit)])}
            />
          </AdminPanel>
          <AdminPanel title="Payment methods">
            <Table
              head={["Method", "Orders", "Revenue"]}
              rows={(data?.byPayment ?? []).map((p) => [p.method, String(p.orders), money(p.revenue)])}
            />
          </AdminPanel>
        </div>

        <AdminPanel title="Order status breakdown">
          <Table
            head={["Status", "Orders", "Value"]}
            rows={(data?.byStatus ?? []).map((s) => [s.status, String(s.orders), money(s.revenue)])}
          />
        </AdminPanel>
      </div>
    </AdminShell>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No data in this range.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
            {head.map((h) => (
                <th key={h} className="px-2 pb-2 font-semibold sm:px-4">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border/60">
              {r.map((cell, j) => (
                <td key={j} className={`break-words px-2 py-2.5 text-xs sm:px-4 sm:text-sm ${j === 0 ? "font-medium" : "tabular-nums"}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
