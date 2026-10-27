import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, Search, Sparkles } from "lucide-react";
import { listStorefront } from "@/lib/store.functions";
import { StoreShell } from "@/components/StoreShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ProductCard, type StoreProduct } from "@/components/ProductCard";
import { Input } from "@/components/ui/input";
import { productionUrlFor } from "@/lib/site-url";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/store/")({
  validateSearch: (search: Record<string, unknown>): { c?: string; q?: string } => {
    const out: { c?: string; q?: string } = {};
    if (typeof search["c"] === "string") out.c = search["c"];
    if (typeof search["q"] === "string") out.q = search["q"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "Buy AI Tools, VPN & Software in Bangladesh | Lovable Credit" },
      { name: "description", content: "Browse all premium digital products at Lovable Credit — ChatGPT, Lovable, Gemini, Canva, VPN and more at the best price in Bangladesh, with instant delivery." },
      { property: "og:title", content: "Buy AI Tools, VPN & Software in Bangladesh | Lovable Credit" },
      { property: "og:description", content: "Browse all premium digital products at Lovable Credit — ChatGPT, Lovable, Gemini, Canva, VPN and more at the best price in Bangladesh, with instant delivery." },
      { name: "twitter:title", content: "Buy AI Tools, VPN & Software in Bangladesh | Lovable Credit" },
      { name: "twitter:description", content: "Browse all premium digital products at Lovable Credit — ChatGPT, Lovable, Gemini, Canva, VPN and more at the best price in Bangladesh, with instant delivery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: productionUrlFor("/store") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/store") }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "All Products — Lovable Credit",
          url: productionUrlFor("/store"),
          description:
            "Browse AI tools, creative apps, VPN, streaming and productivity subscriptions with instant delivery.",
          isPartOf: { "@id": "https://lovablecredit.com/#website" },
          breadcrumb: {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: productionUrlFor("/") },
              { "@type": "ListItem", position: 2, name: "Products", item: productionUrlFor("/store") },
            ],
          },
        }),
      },
    ],
  }),
  component: StorePage,
});

function StorePage() {
  const t = useT();
  const fetchStore = useServerFn(listStorefront);
  const { data, isLoading } = useQuery({
    queryKey: ["storefront"],
    queryFn: () => fetchStore(),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const { c, q: q0 } = Route.useSearch();
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState(q0 ?? "");

  const categories = data?.categories ?? [];
  const linked = c ? categories.find((x: any) => String(x.name).toLowerCase().includes(c.toLowerCase())) : undefined;
  const activeCat = cat === "all" && linked ? (linked as any).id : cat;
  const products = ((data?.products ?? []) as StoreProduct[]).filter((p: any) => {
    const ids: string[] = (p as any).category_ids ?? (p.category_id ? [p.category_id] : []);
    if (activeCat !== "all" && !ids.includes(activeCat)) return false;
    if (q && !p.name.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <StoreShell>
      <section className="mx-auto max-w-7xl px-4 py-10">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {t("Back to Home")}
        </Link>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t("All products")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("Same catalogue as our Telegram bot — pay with Binance Pay or USDT.")}
            </p>
          </div>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="rounded-full pl-9"
              placeholder={t("Search products…")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <CatPill active={activeCat === "all"} onClick={() => setCat("all")} label="All" />
          {categories.map((c: any) => (
            <CatPill
              key={c.id}
              active={activeCat === c.id}
              onClick={() => setCat(c.id)}
              label={c.name}
              iconUrl={c.icon_url}
            />
          ))}
        </div>

        <div className="mt-8 flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <h2 className="text-xl font-bold tracking-tight">
            {activeCat === "all" ? t("Featured Products") : t(categories.find((x: any) => x.id === activeCat)?.name ?? "")}
          </h2>
          <span className="h-px flex-1 bg-border" />
          {!isLoading && <span className="text-sm text-muted-foreground">{products.length} {t("items")}</span>}
        </div>

        {isLoading ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4" aria-busy="true" aria-label={t("Loading catalogue…")}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="aspect-[4/3] animate-pulse bg-secondary/60" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-secondary" />
                  <div className="h-8 w-full animate-pulse rounded-full bg-secondary" />
                </div>
              </div>
            ))}
          </div>
        ) : data?.ok === false ? (
          <p role="alert" className="mt-10 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {data.error ? t(data.error) : t("The product catalogue is temporarily unavailable.")}
          </p>
        ) : products.length === 0 ? (
          <p className="mt-10 text-sm text-muted-foreground">{t("No products found.")}</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </StoreShell>
  );
}

function CatPill({
  active,
  onClick,
  label,
  iconUrl,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  iconUrl?: string | null | undefined;
}) {
  const t = useT();
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition-colors ${
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
      }`}
    >
      <CategoryIcon name={label} iconUrl={iconUrl} className="h-4 w-4" />
      {t(label)}
    </button>
  );
}
