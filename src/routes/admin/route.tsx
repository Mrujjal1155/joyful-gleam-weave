import { createFileRoute, Outlet, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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

type State = "loading" | "login" | "denied" | "mfa-enroll" | "mfa-challenge" | "ok";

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
  if (state === "mfa-enroll") return <MfaEnroll onDone={() => setNonce((n) => n + 1)} />;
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

/** First-time 2FA setup: enroll a TOTP factor, show the QR, verify one code. */
function MfaEnroll({ onDone }: { onDone: () => void }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string>("");
  const [secret, setSecret] = useState<string>("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupNonce, setSetupNonce] = useState(0);
  const lastSetupNonce = useRef<number | null>(null);

  useEffect(() => {
    // React development mode replays effects once. Enrolling twice creates a
    // conflicting unverified factor and leaves the screen waiting forever.
    if (lastSetupNonce.current === setupNonce) return;
    lastSetupNonce.current = setupNonce;
    (async () => {
      setFactorId(null);
      setQr("");
      setSecret("");
      setSetupError(null);

      // An interrupted first setup leaves an unverified factor behind. It has
      // no recoverable QR secret and also blocks a fresh enrollment, so remove
      // only stale, unverified TOTP factors before creating a new one.
      const { data: existing, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) {
        setSetupError(listError.message);
        return;
      }
      const staleFactors = (existing?.all ?? []).filter(
        (factor) => factor.factor_type === "totp" && factor.status === "unverified",
      );
      for (const factor of staleFactors) {
        const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
        if (removeError) {
          setSetupError(removeError.message);
          return;
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Admin authenticator",
      });
      if (error) {
        toast.error(error.message);
        setSetupError(error.message);
        return;
      }
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    })();
  }, [setupNonce]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (error) throw error;
      toast.success("Two-factor authentication is now on");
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
          <CardTitle>Set up two-factor sign-in</CardTitle>
          <CardDescription>
            Admin accounts require an authenticator app. Scan this code with Google Authenticator,
            Authy or 1Password, then enter the 6-digit code it shows.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {qr ? (
            <div className="flex justify-center rounded-lg bg-white p-3">
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(qr)}`}
                alt="Authenticator QR code"
                className="h-44 w-44"
              />
            </div>
          ) : setupError ? (
            <div className="space-y-3">
              <p className="text-sm text-destructive">Could not prepare the authenticator code: {setupError}</p>
              <Button type="button" variant="outline" className="w-full" onClick={() => setSetupNonce((n) => n + 1)}>
                Try again
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Preparing your code…</p>
          )}
          {secret && (
            <p className="break-all text-center font-mono text-xs text-muted-foreground">
              Can't scan? Enter this key manually: {secret}
            </p>
          )}
          <form onSubmit={verify} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="mfa-enroll-code">6-digit code</Label>
              <Input
                id="mfa-enroll-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy || !factorId}>
              {busy ? "Verifying…" : "Turn on two-factor"}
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
