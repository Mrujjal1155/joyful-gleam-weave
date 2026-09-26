import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { requestAdminIpUnlock, unlockAdminIp } from "@/lib/admin-ip-recovery.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck } from "lucide-react";
import { z } from "zod";

export const Route = createFileRoute("/admin-unlock")({
  validateSearch: z.object({ token: z.string().optional() }).parse,
  head: () => ({
    meta: [
      { title: "Admin IP unlock — Lovable Credit" },
      { name: "description", content: "Recover admin access from a new IP address." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: UnlockPage,
});

function UnlockPage() {
  const { token } = useSearch({ from: "/admin-unlock" });
  const request = useServerFn(requestAdminIpUnlock);
  const unlock = useServerFn(unlockAdminIp);

  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    unlock({ data: { token } })
      .then((r) => {
        if (!alive) return;
        setResult(
          r.ok
            ? {
                ok: true,
                message: `Your current IP (${r.ip}) is now allowed. You can sign in to the admin console again.`,
              }
            : { ok: false, message: r.message },
        );
      })
      .catch(() => {
        if (alive) setResult({ ok: false, message: "Unlock failed. Please request a new link." });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      await request({ data: { email } });
      setSent(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="admin-theme admin-grid-bg flex min-h-dvh items-center justify-center px-4">
      <Card className="admin-panel w-full max-w-sm border-0">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
            <ShieldCheck className="h-5 w-5 text-primary" />
          </div>
          <CardTitle>Admin IP unlock</CardTitle>
          <CardDescription>
            Locked out because your internet IP changed? Request a one-time unlock link sent to the
            admin recovery email.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {token ? (
            <p className="text-sm text-muted-foreground">
              {result ? result.message : "Verifying your link…"}
            </p>
          ) : sent ? (
            <p className="text-sm text-muted-foreground">
              If that is the admin recovery address, an unlock link is on its way. Open it from this
              device within 15 minutes.
            </p>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="recovery-email">Admin recovery email</Label>
                <Input
                  id="recovery-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={sending}>
                {sending ? "Sending…" : "Email me an unlock link"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
