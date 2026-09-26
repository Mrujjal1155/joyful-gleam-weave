import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAdminAccess, claimFirstAdmin } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { siteUrlFor } from "@/lib/site-url";

export const Route = createFileRoute("/admin")({
  // ssr disabled previously caused a client-only hydration hang; keep SSR on (component is guarded by useEffect).
  head: () => ({
    meta: [
      { title: "Admin Console — Lovable Credit" },
      { name: "description", content: "Private administration console for the Lovable Credit storefront." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Admin Console — Lovable Credit" },
      { property: "og:description", content: "Private administration console." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminGate,
});

type State = "loading" | "login" | "denied" | "claim" | "mfa-enroll" | "mfa-challenge" | "ok";

function AdminGate() {
  const [state, setState] = useState<State>("loading");
  const [nonce, setNonce] = useState(0);
  const [factorId, setFactorId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let clearedStale = false;

    async function clearStaleSession() {
      // Only ever clear once per mount, otherwise the SIGNED_OUT event re-enters
      // this check and loops forever (freezing the page).
      if (clearedStale) return;
      clearedStale = true;
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }

    async function check() {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        if (alive) setState("login");
        return;
      }
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        // Stale session (e.g. left over from another Supabase project) — clear it.
        await clearStaleSession();
        if (alive) setState("login");
        return;
      }
      try {
        const access = await getAdminAccess();
        if (!alive) return;
        if (!access.signedIn) {
          await clearStaleSession();
          if (alive) setState("login");
          return;
        }
        if (access.isAdmin) {
          // Two-factor gate: admins must hold a verified authenticator factor
          // and an aal2 session before the console renders.
          const { data: factors } = await supabase.auth.mfa.listFactors();
          const totp = (factors?.totp ?? []).find((f) => f.status === "verified");
          if (!totp) return setState("mfa-enroll");
          const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (aal?.currentLevel !== "aal2") {
            setFactorId(totp.id);
            return setState("mfa-challenge");
          }
          return setState("ok");
        }
        setState(access.adminsExist ? "denied" : "claim");
      } catch {
        if (alive) setState("denied");
      }
    }

    void check();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") void check();
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [nonce]);


  if (state === "ok") return <Outlet />;
  if (state === "mfa-enroll") return <MfaEnroll onDone={() => setNonce((n) => n + 1)} />;
  if (state === "mfa-challenge" && factorId)
    return <MfaChallenge factorId={factorId} onDone={() => setNonce((n) => n + 1)} />;
  if (state === "loading")
    return (
      <div className="admin-theme flex min-h-dvh items-center justify-center text-sm text-muted-foreground">
        Checking access…
      </div>
    );
  if (state === "claim")
    return (
      <div className="admin-theme admin-grid-bg flex min-h-dvh items-center justify-center px-4">
        <Card className="admin-panel w-full max-w-sm border-0">
          <CardHeader>
            <CardTitle>Become the owner</CardTitle>
            <CardDescription>
              No admin exists yet. Claim this account as the store owner.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              className="w-full"
              onClick={async () => {
                try {
                  await claimFirstAdmin();
                  toast.success("You are now the admin");
                  setNonce((n) => n + 1);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Could not claim admin");
                }
              }}
            >
              Claim admin access
            </Button>
            <Button variant="outline" className="w-full" onClick={() => supabase.auth.signOut()}>
              Sign out
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  return <AdminLogin denied={state === "denied"} />;
}

function AdminLogin({ denied }: { denied: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"in" | "up">("in");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "up") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: siteUrlFor("/admin") },
        });
        if (error) throw error;
        toast.success("Account created. If email confirmation is on, confirm it first.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-theme admin-grid-bg flex min-h-dvh items-center justify-center px-4">
      <Card className="admin-panel w-full max-w-sm border-0">
        <CardHeader>
          <CardTitle>Admin console</CardTitle>
          <CardDescription>
            {denied
              ? "This account has no admin access. Sign in with an operator account."
              : "Restricted area. Operator credentials required."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">Password</Label>
              <Input
                id="admin-password"
                type="password"
                autoComplete={mode === "up" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Please wait…" : mode === "up" ? "Create account" : "Sign in"}
            </Button>
          </form>
          <Button
            variant="ghost"
            className="w-full text-xs"
            onClick={() => setMode((m) => (m === "in" ? "up" : "in"))}
          >
            {mode === "in" ? "First time? Create the owner account" : "Already have an account? Sign in"}
          </Button>
          {denied && (
            <Button variant="outline" className="w-full" onClick={() => supabase.auth.signOut()}>
              Sign out
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
