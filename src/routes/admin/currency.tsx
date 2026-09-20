import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getAdminRates, saveRate, deleteRate, getBotSettings, saveBotSettings } from "@/lib/admin.functions";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { broadcastSiteUpdate } from "@/lib/site-refresh";

export const Route = createFileRoute("/admin/currency")({
  head: () => ({
    meta: [
      { title: "Currency — Store Admin" },
      { name: "description", content: "Set the default store currency and manage exchange rates against USD." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Currency — Store Admin" },
      { property: "og:description", content: "BDT by default, with rates you control." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CurrencyPage,
});

type Row = { code: string; rate: number; is_active: boolean; locale_tag: string | null };

function CurrencyPage() {
  const qc = useQueryClient();
  const fetchRates = useServerFn(getAdminRates);
  const fetchSettings = useServerFn(getBotSettings);
  const save = useServerFn(saveRate);
  const remove = useServerFn(deleteRate);
  const saveSettings = useServerFn(saveBotSettings);

  const { data } = useQuery({ queryKey: ["admin-rates"], queryFn: () => fetchRates() });
  const { data: settings } = useQuery({ queryKey: ["admin-settings"], queryFn: () => fetchSettings() });

  const [rows, setRows] = useState<Row[]>([]);
  const [defaultCurrency, setDefaultCurrency] = useState("BDT");

  useEffect(() => {
    if (data) setRows(data.map((r) => ({ ...r, rate: Number(r.rate) })));
  }, [data]);
  useEffect(() => {
    if (settings?.["site_default_currency"]) setDefaultCurrency(settings["site_default_currency"]);
  }, [settings]);

  const update = (i: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  async function saveAll() {
    try {
      for (const r of rows) {
        if (!r.code || !Number.isFinite(r.rate) || r.rate <= 0) continue;
        await save({
          data: {
            code: r.code.toUpperCase(),
            rate: Number(r.rate),
            is_active: r.is_active,
            locale_tag: r.locale_tag || null,
          },
        });
      }
      await saveSettings({ data: { values: { site_default_currency: defaultCurrency.toUpperCase() } } });
      toast.success("Currency settings saved");
      broadcastSiteUpdate();
      void qc.invalidateQueries({ queryKey: ["admin-rates"] });
      void qc.invalidateQueries({ queryKey: ["currency-rates"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  return (
    <AdminShell
      title="Currency"
      subtitle="Prices are stored in USD and shown to customers in your default currency"
      actions={
        <Button size="sm" onClick={saveAll}>
          Save changes
        </Button>
      }
    >
      <div className="space-y-5">
        <AdminPanel title="Default currency">
          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="default-cur">Store default</Label>
            <Input
              id="default-cur"
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
              maxLength={5}
            />
            <p className="text-xs text-muted-foreground">
              Customers can still switch currency; this is what they see first.
            </p>
          </div>
        </AdminPanel>

        <AdminPanel
          title="Exchange rates (1 USD =)"
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => setRows((p) => [...p, { code: "", rate: 1, is_active: true, locale_tag: "" }])}
            >
              <Plus className="mr-1 size-4" /> Add currency
            </Button>
          }
        >
          <div className="space-y-3">
            {rows.map((r, i) => (
              <div
                key={`${r.code}-${i}`}
                className="grid grid-cols-1 items-end gap-3 rounded-xl border border-border/60 p-3 sm:grid-cols-[110px_1fr_120px_auto_auto] sm:rounded-none sm:border-0 sm:p-0"
              >
                <div className="space-y-1.5">
                  <Label>Code</Label>
                  <Input value={r.code} maxLength={5} onChange={(e) => update(i, { code: e.target.value.toUpperCase() })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Rate</Label>
                  <Input
                    inputMode="decimal"
                    value={String(r.rate)}
                    onChange={(e) => update(i, { rate: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Locale</Label>
                  <Input
                    value={r.locale_tag ?? ""}
                    placeholder="bn-BD"
                    onChange={(e) => update(i, { locale_tag: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2 pb-2">
                  <Switch checked={r.is_active} onCheckedChange={(v) => update(i, { is_active: v })} />
                  <span className="text-xs text-muted-foreground">Active</span>
                </div>
                <Button
                  className="w-full sm:w-9"
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${r.code}`}
                  onClick={async () => {
                    if (r.code) await remove({ data: { code: r.code } });
                    setRows((p) => p.filter((_, idx) => idx !== i));
                    void qc.invalidateQueries({ queryKey: ["admin-rates"] });
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </AdminPanel>
      </div>
    </AdminShell>
  );
}
