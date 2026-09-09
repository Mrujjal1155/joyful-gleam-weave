import { useMemo } from "react";
import { SITE_DEFAULTS, siteLinks, siteValue, type SiteContent, type SiteLink } from "@/lib/site-content";

export function useSiteContent() {
  const site: SiteContent = useMemo(() => ({}), []);
  const v = (key: string) => siteValue(site, key);
  const links = (key: string): SiteLink[] => siteLinks(site, key);
  return { site, v, links };
}

export function getSiteContent(): SiteContent {
  return {};
}
