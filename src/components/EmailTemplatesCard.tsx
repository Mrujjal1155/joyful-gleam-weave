import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getEmailStatus, sendTestEmail, previewEmailTemplate } from "@/lib/admin.functions";
import { EMAIL_TEMPLATE_CATALOG, type EmailTemplateId } from "@/lib/email/preview-catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle, Eye, Send } from "lucide-react";

/** Lists every email the store sends, with a rendered preview and a test send. */
export function EmailTemplatesCard() {
  const status = useServerFn(getEmailStatus);
  const test = useServerFn(sendTestEmail);
  const preview = useServerFn(previewEmailTemplate);

  const { data: cfg } = useQuery({ queryKey: ["email-status"], queryFn: () => status() });
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<EmailTemplateId | null>(null);
  const [html, setHtml] = useState("");

  const testMut = useMutation({
    mutationFn: () => test({ data: { to } }),
    onSuccess: (r) => (r.ok ? toast.success(r.message) : toast.error(r.message)),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not send"),
  });

  const previewMut = useMutation({
    mutationFn: (id: EmailTemplateId) => preview({ data: { id } }),
    onSuccess: (r) => setHtml(r.html),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not render preview"),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm">
        {cfg?.apiKeyConfigured ? (
          <CheckCircle2 className="size-4 text-emerald-500" />
        ) : (
          <AlertTriangle className="size-4 text-amber-500" />
        )}
        <span>
          {cfg?.apiKeyConfigured
            ? `Sending as ${cfg.from} (key from ${cfg.apiKeySource === "admin" ? "admin panel" : "environment"})`
            : "Add your Resend API key above and save to activate automatic emails."}
        </span>
      </div>

      <div className="space-y-3">
        {EMAIL_TEMPLATE_CATALOG.map((t) => (
          <div key={t.id} className="rounded-lg border border-border/60 p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{t.label}</p>
                <p className="text-xs text-muted-foreground">To: {t.recipient} · {t.trigger}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t.contains}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setOpen(open === t.id ? null : t.id);
                  if (open !== t.id) previewMut.mutate(t.id);
                }}
              >
                <Eye className="mr-1 size-4" /> {open === t.id ? "Hide" : "Preview"}
              </Button>
            </div>
            {open === t.id && (
              <iframe
                title={`${t.label} preview`}
                srcDoc={previewMut.isPending ? "<p style='font-family:sans-serif'>Loading…</p>" : html}
                className="mt-3 h-96 w-full rounded-md border border-border/60 bg-white"
              />
            )}
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="test-to">Send a test email to</Label>
        <div className="flex gap-2">
          <Input id="test-to" value={to} placeholder="you@example.com" onChange={(e) => setTo(e.target.value)} />
          <Button onClick={() => testMut.mutate()} disabled={testMut.isPending || !to}>
            <Send className="mr-1 size-4" /> {testMut.isPending ? "Sending…" : "Send"}
          </Button>
        </div>
      </div>
    </div>
  );
}
