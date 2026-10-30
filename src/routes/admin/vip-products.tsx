import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getBotSettings, listAdminProducts, saveBotSettings } from "@/lib/admin.functions";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { VIP_OFFERS, parseVipMap } from "@/lib/vip-offers";

export const Route = createFileRoute("/admin/vip-products")({
  head: () => ({
    meta: [
      { title: "VIP Product First — Store Admin" },
      { name: "description", content: "Choose which supplier product each VIP Pass card sells." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "VIP Product First — Store Admin" },
      { property: "og:description", content: "Map VIP Pass cards to supplier products." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VipProductsPage,
});

function VipProductsPage() {
  const qc = useQueryClient();
  const fetchSettings = useServerFn(getBotSettings);
  const fetchProducts = useServerFn(listAdminProducts);
  const save = useServerFn(saveBotSettings);
  const settings = useQuery({ queryKey: ["admin-bot-settings"], queryFn: () => fetchSettings() });
  const products = useQuery({ queryKey: ["admin-products"], queryFn: () => fetchProducts() });
  const [map, setMap] = useState<Record<string, string>>({});
  useEffect(() => {
    if (settings.data) setMap(parseVipMap(settings.data["vip_offer_map"]));
  }, [settings.data]);

  const mut = useMutation({
    mutationFn: () => save({ data: { values: { vip_offer_map: JSON.stringify(map) } } }),
    onSuccess: () => {
      toast.success("VIP products saved");
      void qc.invalidateQueries({ queryKey: ["admin-bot-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const list = products.data && "products" in products.data ? products.data.products : [];

  return (
    <AdminShell title="VIP Product First">
      <AdminPanel>
        <p className="mb-4 text-sm text-muted-foreground">Each card on the VIP Pass page (in order) — pick the supplier product a buyer receives. Cards without a product show a disabled Buy now button.</p>
        <div className="space-y-2">
          {VIP_OFFERS.map((o, i) => (
            <div key={o.slot} className="grid items-center gap-2 rounded-lg border border-border p-3 md:grid-cols-[3rem_1fr_minmax(0,22rem)]">
              <span className="text-sm font-bold text-muted-foreground">#{i + 1}</span>
              <div>
                <div className="font-semibold">{o.brand} <span className="text-xs font-normal text-muted-foreground">· {o.section === "insider" ? "Insider-exclusive" : "Annual + Insider"}{o.badge === "unavailable" ? " · unavailable" : ""}</span></div>
                <div className="text-sm text-muted-foreground">{o.title}</div>
              </div>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={map[o.slot] ?? ""}
                onChange={(e) => setMap((m) => { const n = { ...m }; if (e.target.value) n[o.slot] = e.target.value; else delete n[o.slot]; return n; })}
              >
                <option value="">— No product —</option>
                {list.map((p) => (
                  <option key={p.id} value={p.id}>{p.name || p.api_name}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <Button className="mt-4" onClick={() => mut.mutate()} disabled={mut.isPending}>{mut.isPending ? "Saving…" : "Save"}</Button>
      </AdminPanel>
    </AdminShell>
  );
}
