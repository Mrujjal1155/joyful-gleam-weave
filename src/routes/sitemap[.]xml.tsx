import { createFileRoute } from "@tanstack/react-router";

import { listStorefront } from "@/lib/store.functions";
import { PRODUCTION_SITE_URL } from "@/lib/site-url";

/** Pages that are always public and worth indexing. */
const STATIC_PATHS: { path: string; priority: string; changefreq: string }[] = [
  { path: "/", priority: "1.0", changefreq: "daily" },
  { path: "/store", priority: "0.9", changefreq: "daily" },
  { path: "/about", priority: "0.6", changefreq: "monthly" },
  { path: "/blog", priority: "0.7", changefreq: "weekly" },
  { path: "/faq", priority: "0.6", changefreq: "monthly" },
  { path: "/track", priority: "0.5", changefreq: "monthly" },
  { path: "/privacy", priority: "0.3", changefreq: "yearly" },
  { path: "/terms", priority: "0.3", changefreq: "yearly" },
  { path: "/refund", priority: "0.3", changefreq: "yearly" },
];

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const base = PRODUCTION_SITE_URL;
        const today = new Date().toISOString().slice(0, 10);

        const urls: string[] = STATIC_PATHS.map(
          (p) =>
            `<url><loc>${esc(base + p.path)}</loc><lastmod>${today}</lastmod>` +
            `<changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`,
        );

        try {
          const store = await listStorefront();
          if (store.ok) {
            for (const p of store.products) {
              urls.push(
                `<url><loc>${esc(`${base}/store/${p.id}`)}</loc><lastmod>${today}</lastmod>` +
                  `<changefreq>weekly</changefreq><priority>0.8</priority></url>`,
              );
            }
          }
        } catch {
          // Catalogue temporarily unavailable — still serve the static pages.
        }

        const xml =
          `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`;

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
