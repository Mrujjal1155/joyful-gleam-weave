import { createFileRoute } from "@tanstack/react-router";
import { runIpnReceive } from "@/lib/forwarding/endpoints";

/** Alias of /api/public/IPNReceive — the URL registered in the EPS panel. */
export const Route = createFileRoute("/api/IPNReceive")({
  server: {
    handlers: {
      POST: ({ request }) => runIpnReceive(request),
    },
  },
});
