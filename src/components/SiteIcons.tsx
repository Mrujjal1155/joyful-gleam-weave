import { useEffect } from "react";

import { useSiteContent } from "@/lib/use-site-content";

const DEFAULT_FAVICON = "/favicon.png";

/** Remove every existing icon link and install a single fresh one. */
function applyIcon(rel: string, href: string) {
  const links = Array.from(document.head.querySelectorAll<HTMLLinkElement>(`link[rel~="${rel}"]`));
  for (const l of links) l.remove();
  if (!href) return;
  const el = document.createElement("link");
  el.rel = rel;
  el.href = href;
  if (/\.svg($|\?)/i.test(href)) el.type = "image/svg+xml";
  else if (/\.ico($|\?)/i.test(href)) el.type = "image/x-icon";
  else if (/\.png($|\?)/i.test(href)) el.type = "image/png";
  document.head.appendChild(el);
}

function setMeta(attr: "property" | "name", key: string, content: string) {
  if (!content) return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

/**
 * Applies the favicon, Apple touch icon and social share image configured in
 * the admin panel to every page (store, admin, account, auth). Updates live as
 * soon as the admin uploads a new icon — no reload needed.
 */
export function SiteIcons() {
  const { v } = useSiteContent();
  const favicon = v("site_favicon");
  const apple = v("site_apple_icon");
  const og = v("site_og_image");

  useEffect(() => {
    if (typeof document === "undefined") return;
    const icon = favicon || DEFAULT_FAVICON;
    // Cache-busting keeps the browser tab from holding on to the old icon.
    const bust = favicon ? `${icon}${icon.includes("?") ? "&" : "?"}v=${encodeURIComponent(favicon).slice(-24)}` : icon;
    applyIcon("icon", bust);
    applyIcon("shortcut icon", bust);
    applyIcon("apple-touch-icon", apple || bust);
    if (og) {
      const abs = og.startsWith("http") ? og : `${window.location.origin}${og}`;
      setMeta("property", "og:image", abs);
      setMeta("name", "twitter:image", abs);
    }
  }, [favicon, apple, og]);

  return null;
}
