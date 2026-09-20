import { createFileRoute } from "@tanstack/react-router";
import { FWD_CORS, runForward } from "@/lib/forwarding/endpoints";

/**
 * EPS Payment Forwarding — public entry point for connected external websites.
 * Authentication, signature verification, rate limiting and validation all
 * happen server-side inside handleForwardRequest.
 */
export const Route = createFileRoute("/api/public/payment/forward")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: FWD_CORS }),
      POST: ({ request }) => runForward(request, "/api/public/payment/forward"),
    },
  },
});
