import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LogIn, UserPlus } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { StoreShell } from "@/components/StoreShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { productionUrlFor } from "@/lib/site-url";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Lovable Credit" },
      {
        name: "description",
        content: "Create a Lovable Credit account to see your orders and open live support tickets.",
      },
      { property: "og:title", content: "Sign in — Lovable Credit" },
      { property: "og:description", content: "Account access for orders and live support tickets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/auth") }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session) void navigate({ to: "/account" });
      })
      .catch(() => {});
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || password.length < 6) {
      const msg = "Enter your email and a password of at least 6 characters.";
      setError(msg);
      toast.error(msg);
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        toast.success("Welcome back!");
        void navigate({ to: "/account" });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin + "/account" },
        });
        if (error) throw error;
        if (data.session) {
          toast.success("Account created.");
          void navigate({ to: "/account" });
        } else {
          setSent(true);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not sign you in.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <StoreShell>
      <div className="mx-auto w-full max-w-md px-4 py-12">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-2xl">{mode === "login" ? "Sign in" : "Create an account"}</CardTitle>
            <CardDescription>
              An account lets you see all your orders and open live support tickets. You can also order as a guest
              without signing in.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sent ? (
              <div className="space-y-4 text-sm">
                <p className="rounded-xl bg-success/10 p-4 text-success">
                  Check your inbox — we sent a confirmation link to <strong>{email}</strong>. Open it to activate your
                  account, then sign in.
                </p>
                <Button variant="secondary" className="w-full" onClick={() => { setSent(false); setMode("login"); }}>
                  Back to sign in
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                {error ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                  >
                    {error}
                  </p>
                ) : null}
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {mode === "login" ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                  {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
                </Button>
                <button
                  type="button"
                  className="w-full text-sm text-muted-foreground hover:text-primary"
                  onClick={() => setMode(mode === "login" ? "signup" : "login")}
                >
                  {mode === "login" ? "No account yet? Create one" : "Already have an account? Sign in"}
                </button>
              </form>
            )}

            <div className="mt-6 space-y-2 border-t border-border/70 pt-4 text-sm text-muted-foreground">
              <p>
                Ordering as a guest?{" "}
                <Link to="/store" className="font-semibold text-primary">
                  Browse products
                </Link>{" "}
                — no account needed.
              </p>
              <p>
                Already ordered?{" "}
                <Link to="/track" className="font-semibold text-primary">
                  Track your order
                </Link>
                .
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </StoreShell>
  );
}
