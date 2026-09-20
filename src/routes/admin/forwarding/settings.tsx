import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { fwdGetSettings, fwdSaveSettings } from "@/lib/forwarding/admin.functions";
import { SITE_ORIGIN } from "@/lib/site-url";

export const Route = createFileRoute("/admin/forwarding/settings")({
  head: () => ({
    meta: [
      { title: "Forwarding Settings — EPS Forwarding" },
      { name: "description", content: "Security and delivery settings for the EPS payment forwarding module." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Forwarding Settings — EPS Forwarding" },
      { property: "og:description", content: "Forwarding module configuration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ForwardingSettingsPage,
});

function ForwardingSettingsPage() {
  const load = useServerFn(fwdGetSettings);
  const save = useServerFn(fwdSaveSettings);
  const { data } = useQuery({ queryKey: ["fwd-settings"], queryFn: () => load() });
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const val = (k: string, fallback: string) => form[k] ?? fallback;
  const on = (k: string, fallback = true) => {
    const v = (form[k] ?? "").trim().toLowerCase();
    if (!v) return fallback;
    return v === "1" || v === "true" || v === "on";
  };
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <AdminShell title="Forwarding Settings" subtitle="Security and delivery rules for connected websites">
      <div className="space-y-6">
        <AdminPanel title="Module">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">Payment forwarding enabled</p>
                <p className="text-xs text-muted-foreground">Turn off to reject all incoming forwarding requests.</p>
              </div>
              <Switch checked={on("fwd_enabled")} onCheckedChange={(c) => set("fwd_enabled", c ? "1" : "0")} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">Require HMAC request signature</p>
                <p className="text-xs text-muted-foreground">
                  Callers must send x-timestamp and x-signature = HMAC-SHA256(api_secret, "timestamp.body").
                </p>
              </div>
              <Switch
                checked={on("fwd_require_signature")}
                onCheckedChange={(c) => set("fwd_require_signature", c ? "1" : "0")}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Rate limit (requests / minute / website)</Label>
                <Input
                  value={val("fwd_rate_limit_per_min", "60")}
                  onChange={(e) => set("fwd_rate_limit_per_min", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Webhook attempts</Label>
                <Input
                  value={val("fwd_webhook_max_attempts", "5")}
                  onChange={(e) => set("fwd_webhook_max_attempts", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Amount tolerance (BDT)</Label>
                <Input
                  value={val("fwd_amount_tolerance", "1")}
                  onChange={(e) => set("fwd_amount_tolerance", e.target.value)}
                />
              </div>
            </div>
            <Button
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await save({ data: form });
                  toast.success("Settings saved");
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Could not save");
                } finally {
                  setSaving(false);
                }
              }}
            >
              Save settings
            </Button>
          </div>
        </AdminPanel>

        <AdminPanel title="Endpoints for connected websites">
          <div className="space-y-2 text-sm">
            <p>
              Payment request: <code className="rounded bg-secondary px-1.5 py-0.5">POST {SITE_ORIGIN}/api/payment/forward</code>
            </p>
            <p>
              EPS IPN URL (set in the EPS panel):{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5">{SITE_ORIGIN}/api/IPNReceive</code>
            </p>
            <p className="text-xs text-muted-foreground">
              Headers: x-api-key, x-timestamp (unix), x-signature. Webhooks are signed with each website&apos;s webhook
              secret in the X-Webhook-Signature header (HMAC-SHA256 of the raw body) and carry a unique event_id.
            </p>
          </div>
        </AdminPanel>
      </div>
    </AdminShell>
  );
}
