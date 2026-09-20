/**
 * Resolves the public Supabase URL / publishable key on the server.
 *
 * Accepts several env var spellings so the app works on any host
 * (Lovable, Cloudflare Workers, self-hosted). Falls back to the project's
 * public values, which are safe to embed (they are already shipped in the
 * browser bundle). The service-role key is NEVER defaulted.
 */
const FALLBACK_URL = "https://avgtqkuprhsgzhnrtmdn.supabase.co";
const FALLBACK_PUBLISHABLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2Z3Rxa3VwcmhzZ3pobnJ0bWRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NjY5ODAsImV4cCI6MjEwNDU0Mjk4MH0.d_TQ8OTGaDocTLRFsdy9pVmEUwrCffzII6g_H3NkXnY";

function pick(...names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return undefined;
}

export function supabaseUrl(): string {
  return pick("SUPABASE_URL", "VITE_SUPABASE_URL") ?? FALLBACK_URL;
}

export function supabasePublishableKey(): string {
  return (
    pick(
      "SUPABASE_PUBLISHABLE_KEY",
      "VITE_SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_ANON_KEY",
      "VITE_SUPABASE_ANON_KEY",
    ) ?? FALLBACK_PUBLISHABLE_KEY
  );
}

export function supabaseServiceRoleKey(): string | undefined {
  return pick("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY");
}
