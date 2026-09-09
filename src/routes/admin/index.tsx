import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminOverview } from "@/lib/admin.functions";
import { AdminShell, money } from "@/components/AdminShell";
import { Boxes, DollarSign, EyeOff, ReceiptText, ShoppingBag, TrendingUp } from "lucide-react";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Store Admin" },
      { name: "description", content: "Revenue, orders and catalogue overview for your reseller storefront." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Dashboard — Store Admin" },
      { property: "og:description", content: "Live stats for your reseller storefront." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OverviewPage,
});

function OverviewPage() {
  const fetchOverview = useServerFn(getAdminOverview);
  const { data, isLoading } = useQuery({ queryKey: ["admin-overview"], queryFn: () => fetchOverview() });

  const stats = [
    { label: "Revenue", value: money(data?.revenue), icon: DollarSign },
    { label: "Total orders", value: data?.totalOrders ?? 0, icon: ReceiptText },
    { label: "Orders today", value: data?.ordersToday ?? 0, icon: ShoppingBag },
    { label: "Pending payments", value: data?.pending ?? 0, icon: TrendingUp },
    { label: "Products from API", value: data?.products ?? 0, icon: Boxes },
    { label: "Hidden products", value: data?.hidden ?? 0, icon: EyeOff },
  ];

  return (
    <AdminShell title="Dashboard" subtitle="Your reseller storefront at a glance">
      {data && !data.catalogueOk && (
        <div className="mb-5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          Catalogue error: {data.catalogueError ?? "Could not reach the supplier API."}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="admin-panel rounded-2xl p-4 lg:p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-sm text-muted-foreground">{s.label}</p>
              <s.icon className="size-4 shrink-0 text-primary" />
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight tabular-nums lg:text-3xl">
              {isLoading ? "…" : s.value}
            </p>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
