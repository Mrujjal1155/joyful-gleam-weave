import { createFileRoute } from "@tanstack/react-router";

/**
 * Public read endpoint for uploaded website images. The bucket itself stays
 * private; this route streams the file with immutable caching so logos and
 * icons load instantly from the edge cache.
 */
async function serve(request: Request) {
  const url = new URL(request.url);
  const path = decodeURIComponent(url.pathname.replace(/^\/api\/public\/asset\//, ""));
  // Only flat branding files are public. Anything in a folder (support ticket
  // attachments in particular) stays private and needs a signed link.
  if (!path || path.includes("..") || path.includes("/")) {
    return new Response("Not found", { status: 404 });
  }

  // Prefer the admin client, but fall back to the publishable client so branding
  // images keep loading even when the service-role key is not configured.
  let data: Blob | null = null;
  const { supabaseServiceRoleKey } = await import("@/lib/supabase-env.server");
  if (supabaseServiceRoleKey()) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const res = await supabaseAdmin.storage.from("site-assets").download(path);
      if (!res.error) data = res.data;
    } catch {
      data = null;
    }
  }
  if (!data) {
    const { publicDb } = await import("@/lib/public-db.server");
    const res = await publicDb().storage.from("site-assets").download(path);
    if (res.error || !res.data) return new Response("Not found", { status: 404 });
    data = res.data;
  }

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
