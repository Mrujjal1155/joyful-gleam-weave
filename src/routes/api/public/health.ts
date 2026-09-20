import { createFileRoute } from "@tanstack/react-router";

// Diagnostics only: reports WHETHER a variable is configured on the server.
// Never returns any secret value.
const KEYS = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "QORIX_KEY",
  "QORIX_API_KEY",
  "RESEND_API_KEY",
  "EPS_USERNAME",
  "EPS_PASSWORD",
  "EPS_HASH_KEY",
  "EPS_SECRET_KEY",
  "EPS_MERCHANT_ID",
  "EPS_STORE_ID",
  "SITE_URL",
] as const;

export const Route = createFileRoute("/api/public/health")({
  server: {
    handlers: {
      GET: async () => {
        const env: Record<string, boolean> = {};
        for (const key of KEYS) {
          const value = process.env[key];
          env[key] = typeof value === "string" && value.trim().length > 0;
        }
        return new Response(JSON.stringify({ ok: true, env }, null, 2), {
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      },
    },
  },
});
