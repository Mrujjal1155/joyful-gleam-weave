import { createFileRoute } from "@tanstack/react-router";
import { FWD_CORS, runForward } from "@/lib/forwarding/endpoints";

/** Alias of /api/public/payment/forward (documented path for partners). */
export const Route = createFileRoute("/api/payment/forward")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: FWD_CORS }),
      POST: ({ request }) => runForward(request, "/api/payment/forward"),
    },
  },
});
