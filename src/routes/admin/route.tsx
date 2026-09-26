import { createFileRoute, Outlet, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAdminAccess } from "@/lib/admin.functions";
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

type State = "loading" | "login" | "denied" | "mfa-challenge" | "ok";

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
          // 2FA is opt-in from Admin Settings. Once an authenticator has been
          // verified, future sessions must complete its challenge.
          const { data: factors } = await supabase.auth.mfa.listFactors();
          const totp = (factors?.totp ?? []).find((f) => f.status === "verified");
          if (!totp) return setState("ok");
          const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (aal?.currentLevel !== "aal2") {
            setFactorId(totp.id);
            return setState("mfa-challenge");
          }
          return setState("ok");
        }
        setState("denied");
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
  if (state === "mfa-challenge" && factorId)
    return <MfaChallenge factorId={factorId} onDone={() => setNonce((n) => n + 1)} />;
  if (state === "loading")
    return (
      <div className="admin-theme flex min-h-dvh items-center justify-center text-sm text-muted-foreground">
        Checking access…
      </div>
    );
  return <AdminLogin denied={state === "denied"} />;
}

/** Returning admin with 2FA on: ask for the current authenticator code. */
function MfaChallenge({ factorId, onDone }: { factorId: string; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (error) throw error;
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Wrong code, try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-theme admin-grid-bg flex min-h-dvh items-center justify-center px-4">
      <Card className="admin-panel w-full max-w-sm border-0">
        <CardHeader>
          <CardTitle>Two-factor check</CardTitle>
          <CardDescription>Enter the 6-digit code from your authenticator app.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={verify} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="mfa-code">6-digit code</Label>
              <Input
                id="mfa-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Verifying…" : "Verify"}
            </Button>
          </form>
          <Button variant="outline" className="w-full" onClick={() => supabase.auth.signOut()}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function AdminLogin({ denied }: { denied: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [recovering, setRecovering] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  async function recoverPassword() {
    if (!email.trim()) {
      toast.error("Enter your admin email first");
      return;
    }
    setRecovering(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: siteUrlFor("/reset-password"),
      });
      if (error) throw error;
      toast.success("Password reset email requested. Check Inbox and Spam.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not request a reset email");
    } finally {
      setRecovering(false);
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
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Please wait…" : "Sign in"}
            </Button>
          </form>
          <Button
            variant="ghost"
            className="w-full text-xs"
            onClick={recoverPassword}
            disabled={recovering}
          >
            {recovering ? "Requesting reset…" : "Forgot password?"}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Locked out because your IP changed?{" "}
            <Link to="/admin-unlock" className="underline underline-offset-2">
              Recover access
            </Link>
          </p>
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
