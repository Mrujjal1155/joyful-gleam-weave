import { createFileRoute } from "@tanstack/react-router";
import { runIpnReceive } from "@/lib/forwarding/endpoints";

/** EPS IPN receiver on the approved main domain. */
export const Route = createFileRoute("/api/public/IPNReceive")({
  server: {
    handlers: {
      POST: ({ request }) => runIpnReceive(request),
    },
  },
});
