import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Clock, Loader2, Package, TrendingUp, XCircle } from "lucide-react";

import { listLiveOrders } from "@/lib/store.functions";
import { useT } from "@/lib/i18n";
import { HowToOrder } from "@/components/HowToOrder";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.max(1, Math.floor(diff / 60000));
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function LiveLogo({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  const show = !!src && !failed;
  return (
    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-primary/10 text-primary shadow-sm sm:size-12">
      {show ? (
        <img
          src={src ?? undefined}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Package className="size-5" />
      )}
    </span>
  );
}

/**
 * Footer "live orders" feed. Reads a server function that returns only masked
 * emails, the product name and a coarse state — never full customer data.
 */
export function LiveOrders() {
  const t = useT();
  const fetchLive = useServerFn(listLiveOrders);
  const { data } = useQuery({
    queryKey: ["live-orders"],
    queryFn: () => fetchLive(),
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  const items = data?.items ?? [];

  return (
    <section className="border-t border-border/70 bg-background py-14">
      <div className="mx-auto grid max-w-7xl items-start gap-12 px-4 lg:grid-cols-2 lg:gap-16">
        <div className="min-w-0">
        <div className="flex flex-col items-center text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-success/40 bg-success/10 px-4 py-1.5 text-xs font-semibold text-success">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            <TrendingUp className="h-3.5 w-3.5" /> {t("Live orders")}
          </span>
          <h2 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t("Fresh orders")} <span className="text-primary">{t("coming in")}</span>
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("Others are grabbing theirs — don't miss out.")}</p>
        </div>

        <ul className="mt-8 space-y-3">
          {items.map((o) => (
            <li
              key={o.id}
              className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3 transition-colors hover:border-primary/40"
            >
              <LiveLogo src={o.image_url} alt={o.product} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-muted-foreground">
                  {o.email} <span>·</span> {timeAgo(o.created_at)}
                </p>
                <p className="mt-0.5 text-sm font-bold leading-snug text-primary">
                  {t(o.product)}
                  {o.quantity > 1 ? ` ×${o.quantity}` : ""}
                </p>
              </div>
              {o.state === "done" ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {t("Done")}
                </span>
              ) : o.state === "failed" ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive">
                  <XCircle className="h-3.5 w-3.5" /> {t("Failed")}
                </span>
              ) : o.state === "processing" ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("Processing")}
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs font-semibold text-warning">
                  <Clock className="h-3.5 w-3.5" /> {t("Timed out")}
                </span>
              )}
            </li>
          ))}
        </ul>
        </div>
        <HowToOrder />
      </div>
    </section>
  );
}
