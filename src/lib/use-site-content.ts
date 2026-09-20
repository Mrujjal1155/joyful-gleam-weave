import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSiteContent } from "@/lib/shop.functions";
import { siteLinks, siteValue, type SiteContent, type SiteLink } from "@/lib/site-content";
import { subscribeSiteUpdate } from "@/lib/site-refresh";
import { useI18n } from "@/lib/i18n";

export function useSiteContent() {
  const qc = useQueryClient();
  const { t } = useI18n();
  const { data } = useQuery<SiteContent>({
    queryKey: ["site-content"],
    queryFn: () => getSiteContent(),
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    return subscribeSiteUpdate(() => {
      qc.invalidateQueries({ queryKey: ["site-content"] });
    });
  }, [qc]);

  const v = (key: string) => siteValue(data, key);
  const links = (key: string): SiteLink[] => siteLinks(data, key);
  /** Same as `v`, but the text is shown in the visitor's chosen language. */
  const tv = (key: string) => t(siteValue(data, key));
  return { site: data, v, tv, t, links };
}
