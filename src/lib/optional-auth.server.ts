import { createClient } from "@supabase/supabase-js";
import { getRequestHeader } from "@tanstack/react-start/server";
import type { Database } from "@/integrations/supabase/types";
import { supabasePublishableKey, supabaseUrl } from "./supabase-env.server";

/**
 * Resolves the signed-in user id from the request bearer token, or null when
 * there is no (valid) token. Never throws — use for endpoints that must answer
 * "are you an admin?" for anonymous visitors too.
 */
export async function optionalUserId(): Promise<string | null> {
  try {
    const header = getRequestHeader("authorization") ?? getRequestHeader("Authorization");
    if (!header?.startsWith("Bearer ")) return null;
    const token = header.slice("Bearer ".length).trim();
    if (token.split(".").length !== 3) return null;

    const url = supabaseUrl();
    const key = supabasePublishableKey();
    if (!url || !key) return null;

    const client = createClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.getClaims(token);
    if (error || !data?.claims?.sub) return null;
    return data.claims.sub as string;
  } catch {
    return null;
  }
}
