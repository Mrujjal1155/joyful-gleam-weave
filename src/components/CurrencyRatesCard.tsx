import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getAdminRates, saveRate, deleteRate, getBotSettings, saveBotSettings } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { broadcastSiteUpdate } from "@/lib/site-refresh";

type Row = { code: string; rate: number; is_active: boolean; locale_tag: string | null };

/** Default currency + exchange rates, embedded inside the Settings hub. */
export function CurrencyRatesCard() {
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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setRows(data.map((r) => ({ ...r, rate: Number(r.rate) })));
  }, [data]);
  useEffect(() => {
    if (settings?.["site_default_currency"]) setDefaultCurrency(settings["site_default_currency"]);
  }, [settings]);

  const update = (i: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  async function saveAll() {
    setSaving(true);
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
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="max-w-xs space-y-1.5">
        <Label htmlFor="default-cur">Store default currency</Label>
        <Input
          id="default-cur"
          value={defaultCurrency}
          onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
          maxLength={5}
        />
        <p className="text-xs text-muted-foreground">
          Prices are stored in USD; customers see this currency first and can switch.
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">Exchange rates (1 USD =)</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRows((p) => [...p, { code: "", rate: 1, is_active: true, locale_tag: "" }])}
          >
            <Plus className="mr-1 size-4" /> Add currency
          </Button>
        </div>

        {rows.map((r, i) => (
          <div
            key={`${r.code}-${i}`}
            className="grid grid-cols-2 items-end gap-3 rounded-xl border border-border/60 p-3 sm:grid-cols-[110px_1fr_120px_auto_auto] sm:rounded-none sm:border-0 sm:p-0"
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

      <Button onClick={saveAll} disabled={saving}>
        {saving ? "Saving…" : "Save currency settings"}
      </Button>
    </div>
  );
}
