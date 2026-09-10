import { useEffect } from "react";

import { useSiteContent } from "@/lib/use-site-content";

function setLink(rel: string, href: string, sizes?: string) {
  if (!href) return;
  const selector = sizes ? `link[rel="${rel}"][sizes="${sizes}"]` : `link[rel="${rel}"]`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement("link");
    el.rel = rel;
    if (sizes) el.sizes = sizes;
    document.head.appendChild(el);
  }
  if (el.href !== href) el.href = href;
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
 * the admin panel. Nothing is rendered when the admin has not uploaded one.
 */
export function SiteIcons() {
  const { v } = useSiteContent();
  const favicon = v("site_favicon");
  const apple = v("site_apple_icon");
  const og = v("site_og_image");

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (favicon) setLink("icon", favicon);
    if (apple || favicon) setLink("apple-touch-icon", apple || favicon);
    if (og) {
      const abs = og.startsWith("http") ? og : `${window.location.origin}${og}`;
      setMeta("property", "og:image", abs);
      setMeta("name", "twitter:image", abs);
    }
  }, [favicon, apple, og]);

  return null;
}
