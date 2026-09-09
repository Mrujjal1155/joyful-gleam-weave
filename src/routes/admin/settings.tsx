import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getBotSettings, saveBotSettings } from "@/lib/admin.functions";
import { AdminShell } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { SettingsHub, type HubSection } from "@/components/SettingsHub";
import { toast } from "sonner";
import { Mail, Percent, Wallet } from "lucide-react";
import { broadcastSiteUpdate } from "@/lib/site-refresh";

export const Route = createFileRoute("/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Store Admin" },
      { name: "description", content: "Pricing margin, order emails and customer payment details for your store." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Settings — Store Admin" },
      { property: "og:description", content: "Pricing, email and payment configuration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

type FieldDef = {
  key: string;
  label: string;
  hint?: string;
  type?: "text" | "textarea" | "switch";
  placeholder?: string;
};

const SECTIONS: Array<{ id: string; title: string; description: string; icon: typeof Mail; fields: FieldDef[] }> = [
  {
    id: "pricing",
    title: "Pricing",
    description: "Default markup applied to every supplier price.",
    icon: Percent,
    fields: [
      {
        key: "pricing_margin_percent",
        label: "Global margin (%)",
        hint: "Applied to products without a custom price.",
        placeholder: "50",
      },
      { key: "pricing_round_to", label: "Round prices to (BDT)", hint: "0 = no rounding.", placeholder: "0" },
    ],
  },
  {
    id: "email",
    title: "Email",
    description: "Where order notifications are sent from and to.",
    icon: Mail,
    fields: [
      { key: "email_enabled", label: "Send order emails", type: "switch" },
      { key: "email_from_name", label: "From name", placeholder: "QORIX Store" },
      { key: "email_from_address", label: "From address", placeholder: "orders@yourdomain.com" },
      { key: "email_admin_notify", label: "Notify admin address", placeholder: "you@yourdomain.com" },
      {
        key: "email_order_template",
        label: "Order email message",
        type: "textarea",
        hint: "Use {order}, {product}, {total}, {name}.",
      },
    ],
  },
  {
    id: "payments",
    title: "Payments",
    description: "Addresses customers pay to. Private API keys stay in server secrets.",
    icon: Wallet,
    fields: [
      { key: "pay_binance_id", label: "Binance Pay ID", placeholder: "123456789" },
      { key: "pay_usdt_bep20", label: "USDT address (BEP-20)", placeholder: "0x…" },
      { key: "pay_usdt_trc20", label: "USDT address (TRC-20)", placeholder: "T…" },
      { key: "pay_paykori_enabled", label: "Enable bKash / Nagad / Rocket (Paykori)", type: "switch" },
      { key: "pay_instructions", label: "Checkout payment note", type: "textarea" },
    ],
  },
];

function SettingsPage() {
  const qc = useQueryClient();
  const fetchSettings = useServerFn(getBotSettings);
  const save = useServerFn(saveBotSettings);
  const { data } = useQuery({ queryKey: ["admin-settings"], queryFn: () => fetchSettings() });

  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setValues(data);
  }, [data]);

  const set = (key: string, value: string) => setValues((p) => ({ ...p, [key]: value }));

  async function submit() {
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      for (const section of SECTIONS) for (const f of section.fields) payload[f.key] = values[f.key] ?? "";
      await save({ data: { values: payload } });
      toast.success("Settings saved");
      broadcastSiteUpdate();
      void qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const sections: HubSection[] = SECTIONS.map((s) => ({
    id: s.id,
    title: s.title,
    description: s.description,
    icon: s.icon,
    keywords: s.fields.map((f) => f.label).join(" "),
    content: (
      <div className="space-y-4">
        {s.fields.map((f) =>
          f.type === "switch" ? (
            <div key={f.key} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2">
              <Label htmlFor={f.key}>{f.label}</Label>
              <Switch
                id={f.key}
                checked={values[f.key] === "1"}
                onCheckedChange={(v) => set(f.key, v ? "1" : "0")}
              />
            </div>
          ) : (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={f.key}>{f.label}</Label>
              {f.type === "textarea" ? (
                <Textarea
                  id={f.key}
                  rows={4}
                  value={values[f.key] ?? ""}
                  placeholder={f.placeholder ?? ""}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              ) : (
                <Input
                  id={f.key}
                  value={values[f.key] ?? ""}
                  placeholder={f.placeholder ?? ""}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              )}
              {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
            </div>
          ),
        )}
      </div>
    ),
  }));

  return (
    <AdminShell
      title="Settings"
      subtitle="Pricing, email and payment configuration"
      actions={
        <Button onClick={submit} disabled={saving}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      }
    >
      <SettingsHub sections={sections} />
    </AdminShell>
  );
}
