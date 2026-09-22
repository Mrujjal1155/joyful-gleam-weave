import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useSiteContent } from "@/lib/use-site-content";

declare global {
  interface Window {
    fbq?: any;
  }
}

function loadPixel(pixelId: string) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  if (window.fbq) return;

  const f = window as any;
  if (!f._fbq) f._fbq = f.fbq;

  const n = function (...args: any[]) {
    n.callMethod ? n.callMethod.apply(n, args) : n.queue.push(args);
  } as any;
  f.fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];

  const b = document;
  const e = "script";
  const v = "https://connect.facebook.net/en_US/fbevents.js";
  const t = b.createElement(e) as HTMLScriptElement;
  t.async = true;
  t.src = v;
  const s = b.getElementsByTagName(e)[0];
  if (s?.parentNode) s.parentNode.insertBefore(t, s);

  f.fbq("init", pixelId);
  f.fbq("track", "PageView");
}

/** Fire a Meta standard event safely. No-op if the pixel is not loaded. */
export function metaEvent(event: string, params?: Record<string, any>) {
  if (typeof window === "undefined" || !window.fbq) return;
  window.fbq("track", event, params);
}

/** Loads the Meta Pixel base code from the admin-configured Pixel ID and tracks PageView on every route change. */
export function MetaPixel() {
  const { v } = useSiteContent();
  const pixelId = v("site_meta_pixel_id").trim();
  const initialized = useRef(false);

  useEffect(() => {
    if (!pixelId || initialized.current) return;
    loadPixel(pixelId);
    initialized.current = true;
  }, [pixelId]);

  const location = useRouterState({
    select: (s) => ({ pathname: s.location.pathname, search: s.location.searchStr }),
  });

  useEffect(() => {
    if (!pixelId || !window.fbq) return;
    window.fbq("track", "PageView");
  }, [pixelId, location.pathname, location.search]);

  return null;
}
