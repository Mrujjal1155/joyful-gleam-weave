import { createFileRoute } from "@tanstack/react-router";

/**
 * Public read endpoint for uploaded website images. The bucket itself stays
 * private; this route streams the file with immutable caching so logos and
 * icons load instantly from the edge cache.
 */
async function serve(request: Request) {
  const url = new URL(request.url);
  const path = decodeURIComponent(url.pathname.replace(/^\/api\/public\/asset\//, ""));
  if (!path || path.includes("..")) return new Response("Not found", { status: 404 });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.storage.from("site-assets").download(path);
  if (error || !data) return new Response("Not found", { status: 404 });

  return new Response(data, {
    headers: {
      "Content-Type": data.type || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

export const Route = createFileRoute("/api/public/asset/$")({
  server: {
    handlers: {
      GET: ({ request }) => serve(request),
    },
  },
});
