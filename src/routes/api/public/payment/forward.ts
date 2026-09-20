import { createFileRoute } from "@tanstack/react-router";

/**
 * EPS Payment Forwarding — public entry point for connected external websites.
 * Authentication, signature verification, rate limiting and validation all
 * happen inside handleForwardRequest (server-only).
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-api-key, x-timestamp, x-signature",
  "Cache-Control": "no-store",
};

export async function runForward(request: Request, endpoint: string) {
  try {
    const { handleForwardRequest } = await import("@/lib/forwarding/core.server");
    const result = await handleForwardRequest(request, endpoint);
    return Response.json(result.body, { status: result.status, headers: CORS });
  } catch (e) {
    console.error("[forwarding] forward failed:", e);
    return Response.json({ success: false, message: "Internal error." }, { status: 500, headers: CORS });
  }
}

export const Route = createFileRoute("/api/public/payment/forward")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS }),
      POST: ({ request }) => runForward(request, "/api/public/payment/forward"),
    },
  },
});
