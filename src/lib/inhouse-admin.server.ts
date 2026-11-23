import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function requireInhouseAdmin(context: { supabase: SupabaseClient<Database>; userId: string; claims: Record<string, unknown> }) {
  const { data: allowed, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || allowed !== true) throw new Error("Forbidden: admin access required.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (context.claims["aal"] !== "aal2") {
    const { data, error: factorError } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: context.userId });
    if (factorError) throw new Error("Could not verify account security.");
    if (data.factors.some((factor) => factor.factor_type === "totp" && factor.status === "verified")) {
      throw new Error("Two-factor verification required. Sign in again with your authenticator code.");
    }
  }
  return supabaseAdmin;
}