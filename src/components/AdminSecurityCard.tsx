import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import QRCode from "qrcode";
import { Copy } from "lucide-react";

/** Two-factor authentication setup for the admin console. */
export function AdminSecurityCard() {
  const [mfaBusy, setMfaBusy] = useState(false);
  const [verifiedFactorId, setVerifiedFactorId] = useState<string | null>(null);
  const [setupFactorId, setSetupFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const loadedMfa = useRef(false);

  useEffect(() => {
    if (loadedMfa.current) return;
    loadedMfa.current = true;
    void supabase.auth.mfa.listFactors().then(({ data: factors, error }) => {
      if (error) {
        toast.error(error.message);
        return;
      }
      const verified = (factors?.totp ?? []).find((factor) => factor.status === "verified");
      setVerifiedFactorId(verified?.id ?? null);
    });
  }, []);

  async function startMfaSetup() {
    setMfaBusy(true);
    try {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) throw listError;
      for (const factor of factors?.all ?? []) {
        if (factor.factor_type === "totp" && factor.status === "unverified") {
          const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
          if (error) throw error;
        }
      }
      const { data: enrolled, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Admin authenticator",
      });
      if (error) throw error;
      setSetupFactorId(enrolled.id);
      // Supabase's SVG QR gets blocked by the site's CSP, so render it locally.
      const dataUrl = await QRCode.toDataURL(enrolled.totp.uri, { margin: 1, width: 256 });
      setQr(dataUrl);
      setSecret(enrolled.totp.secret);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start two-factor setup");
    } finally {
      setMfaBusy(false);
    }
  }

  async function verifyMfa() {
    if (!setupFactorId) return;
    setMfaBusy(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setupFactorId, code: code.trim() });
      if (error) throw error;
      setVerifiedFactorId(setupFactorId);
      setSetupFactorId(null);
      setQr("");
      setSecret("");
      setCode("");
      toast.success("Two-factor authentication is now on");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Wrong code, try again");
    } finally {
      setMfaBusy(false);
    }
  }

  async function disableMfa() {
    if (!verifiedFactorId) return;
    setMfaBusy(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: verifiedFactorId });
      if (error) throw error;
      setVerifiedFactorId(null);
      toast.success("Two-factor authentication is off");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not turn off two-factor authentication");
    } finally {
      setMfaBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-border/60 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="space-y-1 text-sm">
          <p className="font-medium">Two-factor authentication</p>
          <p className="text-xs text-muted-foreground">
            {verifiedFactorId
              ? "On. Future sign-ins will require the code from your authenticator app."
              : "Off. Turn it on when you are ready by scanning a QR code with your authenticator app."}
          </p>
        </div>
      </div>
      {!verifiedFactorId && !setupFactorId && (
        <Button size="sm" variant="outline" onClick={startMfaSetup} disabled={mfaBusy}>
          {mfaBusy ? "Preparing…" : "Set up authenticator"}
        </Button>
      )}
      {setupFactorId && (
        <div className="space-y-3">
          <div className="flex justify-center rounded-lg bg-background p-3">
            {qr ? (
              <img src={qr} alt="Authenticator QR code" className="h-44 w-44" />
            ) : (
              <p className="text-xs text-muted-foreground">Preparing QR…</p>
            )}
          </div>
          {secret && (
            <div className="flex items-center justify-center gap-2">
              <p className="break-all text-center font-mono text-xs text-muted-foreground">Manual key: {secret}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(secret);
                    toast.success("Manual key copied");
                  } catch {
                    toast.error("Could not copy — long-press or select the key to copy it");
                  }
                }}
              >
                <Copy className="mr-1 h-3.5 w-3.5" /> Copy
              </Button>
            </div>
          )}
          <input
            aria-label="6-digit authenticator code"
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6-digit code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          />
          <Button size="sm" onClick={verifyMfa} disabled={mfaBusy || code.length !== 6}>
            {mfaBusy ? "Verifying…" : "Verify and turn on"}
          </Button>
        </div>
      )}
      {verifiedFactorId && (
        <Button size="sm" variant="outline" onClick={disableMfa} disabled={mfaBusy}>
          {mfaBusy ? "Please wait…" : "Turn off two-factor"}
        </Button>
      )}
    </div>
  );
}
