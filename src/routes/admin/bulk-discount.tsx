import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";

import { getAdminRates, getBotSettings, listAdminProducts, saveBotSettings } from "@/lib/admin.functions";
import { BULK_KEY_PREFIX, parseBulkTiers, tierUnitPrice, type BulkTier } from "@/lib/bulk-discount";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/admin/bulk-discount")({
  head: () => ({
    meta: [
      { title: "Bulk discount — Store Admin" },
      { name: "description", content: "Set quantity-based prices for each product." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Bulk discount — Store Admin" },
      { property: "og:description", content: "Quantity slots with percent or flat per-account prices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BulkDiscountPage,
});

type Row = { min_qty: string; type: "percent" | "fixed"; value: string };
type P = { id: string; name: string; price: number };

function BulkDiscountPage() {
  const qc = useQueryClient();
  const fetchProducts = useServerFn(listAdminProducts);
  const fetchSettings = useServerFn(getBotSettings);
  const save = useServerFn(saveBotSettings);

  const { data: pd } = useQuery({ queryKey: ["admin-products"], queryFn: () => fetchProducts() });
  const { data: settings } = useQuery({ queryKey: ["admin-bot-settings"], queryFn: () => fetchSettings() });
  const fetchRates = useServerFn(getAdminRates);
  const { data: rates } = useQuery({ queryKey: ["admin-rates"], queryFn: () => fetchRates() });

  const products = useMemo(
    () =>
      ((pd?.products ?? []) as unknown as Array<{ id: string; name: string | null; api_name?: string | null; selling_price?: number }>).map((p) => ({ id: p.id, name: String(p.name ?? p.api_name ?? p.id), price: Number(p.selling_price ?? 0) })).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [pd],
  );
  const tiersFor = (id: string) => parseBulkTiers(settings?.[BULK_KEY_PREFIX + id]);

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);

  const product = products.find((p) => p.id === selected);
  const base = Number(product?.price ?? 0);
  const bdtRate = Number(rates?.find((r) => r.code.toUpperCase() === "BDT" && r.is_active)?.rate ?? 0) || 122;
  const bdt = (usd: number) => `৳${Math.round(usd * bdtRate).toLocaleString("en-US")}`;

  function pick(id: string) {
    setSelected(id);
    const t = tiersFor(id);
    setRows(
      t.length
        ? t.map((x) => ({ min_qty: String(x.min_qty), type: x.type, value: String(x.value) }))
        : [
            { min_qty: "2", type: "percent", value: "5" },
            { min_qty: "5", type: "percent", value: "10" },
            { min_qty: "10", type: "percent", value: "15" },
          ],
    );
  }

  async function persist(list: Row[]) {
    if (!selected) return;
    const tiers: BulkTier[] = [];
    for (const r of list) {
      const q = Math.floor(Number(r.min_qty));
      const v = Number(r.value);
      if (!(q >= 1)) { toast.error("Each slot needs a quantity of 1 or more."); return; }
      if (!(v > 0)) { toast.error("Each slot needs a value greater than 0."); return; }
      if (r.type === "percent" && v > 100) { toast.error("Percent cannot be above 100."); return; }
      if (tiers.some((t) => t.min_qty === q)) { toast.error(`Quantity ${q} is used twice.`); return; }
      tiers.push({ min_qty: q, type: r.type, value: v });
    }
    tiers.sort((a, b) => a.min_qty - b.min_qty);
    setSaving(true);
    try {
      await save({ data: { values: { [BULK_KEY_PREFIX + selected]: tiers.length ? JSON.stringify(tiers) : "" } } });
      toast.success(tiers.length ? "Bulk discount saved" : "Bulk discount removed");
      await qc.invalidateQueries({ queryKey: ["admin-bot-settings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const shown = products.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <AdminShell title="Bulk discount" subtitle="Cheaper per-account price when customers buy more">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <AdminPanel title="1. Choose a product">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products…" />
          <div className="mt-3 max-h-[60vh] space-y-1 overflow-y-auto">
            {shown.map((p) => {
              const n = tiersFor(p.id).length;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pick(p.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${selected === p.id ? "border-primary bg-primary/10" : "border-border/60 hover:border-primary/50"}`}
                >
                  <span className="min-w-0 truncate">{p.name}</span>
                  {n ? (
                    <span className="shrink-0 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                      {n} slots
                    </span>
                  ) : null}
                </button>
              );
            })}
            {!shown.length ? <p className="text-sm text-muted-foreground">No products found.</p> : null}
          </div>
        </AdminPanel>

        <AdminPanel title={product ? `2. Slots for ${product.name}` : "2. Slots"}>
          {!product ? (
            <p className="text-sm text-muted-foreground">Pick a product on the left.</p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Normal price: <b className="text-foreground">${base.toFixed(2)} <span className="text-primary">({bdt(base)})</span></b> per account. The biggest slot the
                customer reaches is used. Coupons do not work when a bulk discount is active.
              </p>
              {rows.map((r, i) => {
                const q = Math.floor(Number(r.min_qty));
                const v = Number(r.value);
                const unit = q >= 1 && v > 0 ? tierUnitPrice(base, { min_qty: q, type: r.type, value: v }) : null;
                return (
                  <div key={i} className="grid gap-2 rounded-lg border border-border/60 p-3 sm:grid-cols-[90px_150px_minmax(0,1fr)_auto] sm:items-end">
                    <label className="space-y-1 text-xs">
                      <span>Quantity (from)</span>
                      <Input type="number" min="1" value={r.min_qty} onChange={(e) => setRow(i, { min_qty: e.target.value })} />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span>Type</span>
                      <select
                        value={r.type}
                        onChange={(e) => setRow(i, { type: e.target.value === "fixed" ? "fixed" : "percent" })}
                        className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
                      >
                        <option value="percent">Percent off (%)</option>
                        <option value="fixed">Flat price / account (USD)</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span>{r.type === "percent" ? "Percent off" : "Price per account (USD)"}</span>
                      <Input type="number" min="0" step="0.01" value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} />
                       {r.type === "fixed" && v > 0 ? (
                         <span className="block text-[11px] text-muted-foreground">Entered price: {bdt(v)} per account</span>
                       ) : null}
                      {unit != null ? (
                         <span className="block break-words text-[11px] leading-5 text-primary">
                           = ${unit.toFixed(2)} ({bdt(unit)}) each · {q} accounts = ${(unit * q).toFixed(2)} ({bdt(unit * q)})
                          {unit >= base ? " (no saving!)" : ""}
                        </span>
                      ) : null}
                    </label>
                    <Button variant="outline" size="icon" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() =>
                    setRows((rs) => [...rs, { min_qty: String((Math.max(0, ...rs.map((r) => Number(r.min_qty) || 0)) || 1) + 1), type: "percent", value: "5" }])
                  }
                >
                  <Plus className="h-4 w-4" /> Add slot
                </Button>
                <Button onClick={() => void persist(rows)} disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
                <Button variant="destructive" disabled={saving} onClick={() => { setRows([]); void persist([]); }}>
                  Remove bulk discount
                </Button>
              </div>
            </div>
          )}
        </AdminPanel>
      </div>
    </AdminShell>
  );
}
