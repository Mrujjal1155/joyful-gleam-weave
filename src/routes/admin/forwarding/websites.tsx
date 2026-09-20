import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, Plus, RefreshCw } from "lucide-react";

import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge, bdt, when } from "@/components/forwarding/bits";
import { IntegrationDocs } from "@/components/forwarding/IntegrationDocs";
import {
  fwdListWebsites,
  fwdSaveWebsite,
  fwdToggleWebsite,
  fwdRegenerateSecret,
  type FwdWebsite,
} from "@/lib/forwarding/admin.functions";

export const Route = createFileRoute("/admin/forwarding/websites")({
  head: () => ({
    meta: [
      { title: "Connected Websites — EPS Forwarding" },
      { name: "description", content: "Register external websites that forward payments through this gateway." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Connected Websites — EPS Forwarding" },
      { property: "og:description", content: "Manage connected website credentials." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WebsitesPage,
});

type Draft = { id?: string; name: string; domain: string; website_code: string; webhook_url: string };
const EMPTY: Draft = { name: "", domain: "https://", website_code: "", webhook_url: "https://" };

function WebsitesPage() {
  const qc = useQueryClient();
  const list = useServerFn(fwdListWebsites);
  const save = useServerFn(fwdSaveWebsite);
  const toggle = useServerFn(fwdToggleWebsite);
  const regen = useServerFn(fwdRegenerateSecret);

  const { data, isLoading } = useQuery({ queryKey: ["fwd-websites"], queryFn: () => list() });
  const websites = data?.websites ?? [];

  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [revealed, setRevealed] = useState<{ title: string; lines: string[] } | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const invalidate = () => void qc.invalidateQueries({ queryKey: ["fwd-websites"] });

  const saveMut = useMutation({
    mutationFn: () =>
      save({
        data: {
          ...(draft.id ? { id: draft.id } : {}),
          name: draft.name,
          domain: draft.domain,
          website_code: draft.website_code,
          webhook_url: draft.webhook_url,
        },
      }),
    onSuccess: (res) => {
      setDraft(EMPTY);
      invalidate();
      if (res.created) {
        setRevealed({
          title: "Credentials — copy them now, they are shown only once",
          lines: [`API key: ${res.api_key}`, `API secret: ${res.api_secret}`, `Webhook secret: ${res.webhook_secret}`],
        });
        toast.success("Website connected");
      } else {
        toast.success("Website updated");
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  return (
    <AdminShell title="Connected Websites" subtitle="External sites that forward payments through this gateway">
      <div className="space-y-6">
        <AdminPanel title={draft.id ? "Edit website" : "Add website"}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Website name</Label>
              <Input value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Store A" />
            </div>
            <div className="space-y-1.5">
              <Label>Website code</Label>
              <Input
                value={draft.website_code}
                onChange={(e) => set("website_code", e.target.value.toUpperCase())}
                placeholder="STORE_A"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Domain</Label>
              <Input value={draft.domain} onChange={(e) => set("domain", e.target.value)} placeholder="https://store-a.com" />
            </div>
            <div className="space-y-1.5">
              <Label>Webhook URL</Label>
              <Input
                value={draft.webhook_url}
                onChange={(e) => set("webhook_url", e.target.value)}
                placeholder="https://store-a.com/api/payment/webhook"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
              <Plus className="mr-1 size-4" /> {draft.id ? "Save changes" : "Add website"}
            </Button>
            {draft.id && (
              <Button variant="outline" onClick={() => setDraft(EMPTY)}>
                Cancel
              </Button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            API key, API secret and webhook secret are generated automatically and displayed once.
          </p>
        </AdminPanel>

        {revealed && (
          <AdminPanel title={revealed.title}>
            <pre className="overflow-x-auto rounded-lg bg-secondary p-3 text-xs">{revealed.lines.join("\n")}</pre>
            <Button className="mt-3" variant="outline" onClick={() => setRevealed(null)}>
              I have copied them
            </Button>
          </AdminPanel>
        )}

        <AdminPanel title="Websites">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : websites.length === 0 ? (
            <p className="text-sm text-muted-foreground">No websites connected yet.</p>
          ) : (
            <div className="space-y-3">
              {websites.map((w: FwdWebsite) => (
                <div key={w.id} className="rounded-xl border border-border/70 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{w.name}</span>
                    <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs">{w.website_code}</span>
                    <StatusBadge status={w.status === "active" ? "SUCCESS" : "FAILED"} />
                    <span className="ml-auto text-xs text-muted-foreground">Added {when(w.created_at)}</span>
                  </div>
                  <div className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                    <p>Domain: {w.domain}</p>
                    <p>Webhook: {w.webhook_url}</p>
                    <p className="font-mono">API key: {w.api_key}</p>
                    <p className="font-mono">API secret: {w.api_secret_masked}</p>
                    <p className="font-mono">Webhook secret: {w.webhook_secret_masked}</p>
                    <p>
                      {w.tx_count} transactions · {bdt(w.success_amount)} settled · {w.failed_count} failed
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft({
                          id: w.id,
                          name: w.name,
                          domain: w.domain,
                          website_code: w.website_code,
                          webhook_url: w.webhook_url,
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await toggle({ data: { id: w.id, active: w.status !== "active" } });
                        invalidate();
                      }}
                    >
                      {w.status === "active" ? "Disable" : "Enable"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const res = await regen({ data: { id: w.id, kind: "api" } });
                        setRevealed({ title: `New API secret for ${w.website_code}`, lines: [res.secret] });
                        invalidate();
                      }}
                    >
                      <KeyRound className="mr-1 size-4" /> New API secret
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const res = await regen({ data: { id: w.id, kind: "webhook" } });
                        setRevealed({ title: `New webhook secret for ${w.website_code}`, lines: [res.secret] });
                        invalidate();
                      }}
                    >
                      <RefreshCw className="mr-1 size-4" /> New webhook secret
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminPanel>

        <IntegrationDocs />
      </div>
    </AdminShell>
  );
}
