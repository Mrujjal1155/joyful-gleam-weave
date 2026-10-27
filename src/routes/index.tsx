import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { listStorefront } from "@/lib/store.functions";
import { StoreShell } from "@/components/StoreShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ProductCard, type StoreProduct } from "@/components/ProductCard";
import { HeroAnimation } from "@/components/HeroAnimation";
import { productionUrlFor } from "@/lib/site-url";
import { useT } from "@/lib/i18n";
import explainerVideo from "@/assets/lovable-credit-explainer-stream.mp4.asset.json";
import explainerPoster from "@/assets/lovable-credit-explainer-poster.jpg.asset.json";

// Self-hosted custom domains do not serve Lovable's /__l5e asset gateway.
// Use the public asset host on both SSR and the client, including the poster.
const explainerAssetOrigin = "https://joyful-gleam-weave.lovable.app";
const explainerVideoUrl = new URL(explainerVideo.url, explainerAssetOrigin).href;
const explainerPosterUrl = new URL(explainerPoster.url, explainerAssetOrigin).href;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Lovable Credit — AI Tools, VPN & Creative Apps at the Best Price" },
      {
        name: "description",
        content:
          "Buy premium AI tools, VPN and creative apps at the lowest price in Bangladesh. Genuine subscriptions with instant delivery after payment at Lovable Credit.",
      },
      { property: "og:title", content: "Lovable Credit — AI Tools, VPN & Creative Apps at the Best Price" },
      { property: "og:description", content: "Buy premium AI tools, VPN and creative apps at the lowest price in Bangladesh. Genuine subscriptions with instant delivery after payment at Lovable Credit." },
      { property: "og:image", content: explainerPosterUrl },
      { name: "twitter:image", content: explainerPosterUrl },
      { name: "twitter:title", content: "Lovable Credit — AI Tools, VPN & Creative Apps at the Best Price" },
      { name: "twitter:description", content: "Buy premium AI tools, VPN and creative apps at the lowest price in Bangladesh. Genuine subscriptions with instant delivery after payment at Lovable Credit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: productionUrlFor("/") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/") }],
  }),
  component: Landing,
});

function Landing() {
  const t = useT();
  const fetchStore = useServerFn(listStorefront);
  const { data } = useQuery({ queryKey: ["storefront"], queryFn: () => fetchStore() });

  const categories = data?.categories ?? [];
  const products = (data?.products ?? []) as StoreProduct[];
  const countFor = (id: string) =>
    products.filter((p: any) => (p.category_ids ?? (p.category_id ? [p.category_id] : [])).includes(id)).length;

  return (
    <StoreShell>
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-border">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(65% 60% at 50% 0%, color-mix(in oklab, var(--primary) 14%, transparent), transparent 70%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-8 lg:pb-16 lg:pt-12">
          <HeroAnimation items={(data?.heroItems ?? []) as any} products={products} />
        </div>
      </section>

      <section aria-labelledby="service-video-title" className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <h2 id="service-video-title" className="mb-4 text-xl font-bold sm:text-2xl">
          {t("Lovable Credit — আমাদের সেবা")}
        </h2>
        <video
          aria-label="Lovable Credit বাংলা পরিচিতি ভিডিও"
          className="aspect-video w-full rounded-lg border border-border bg-muted object-contain"
          controls
          playsInline
          preload="none"
          poster={explainerPosterUrl}
        >
          <source src={explainerVideoUrl} type="video/mp4" />
          <a href={explainerVideoUrl}>{t("ভিডিও দেখুন")}</a>
        </video>
      </section>

      {data?.ok === false ? (
        <section className="mx-auto max-w-7xl px-4 py-8">
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {data.error ? t(data.error) : t("The product catalogue is temporarily unavailable.")}
          </p>
        </section>
      ) : null}

      {/* Categories */}
      {categories.length > 0 && (
        <CategorySection categories={categories} products={products} countFor={countFor} />
      )}

      {/* Featured */}
      {products.length > 0 && <FeaturedSection products={products} />}
    </StoreShell>
  );
}

function CategorySection({
  categories,
  products,
  countFor,
}: {
  categories: any[];
  products: StoreProduct[];
  countFor: (id: string) => number;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(6);

  // Responsive default limit so each breakpoint fills its grid rows without blanks.
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      if (w < 640) setLimit(5);        // 2-col grid → 5 cats + More = 6 cards (3 full rows)
      else if (w < 1024) setLimit(8);  // 3-col grid → 8 cats + More = 9 cards (3 full rows)
      else setLimit(9);                // 5-col grid → 9 cats + More = 10 cards (2 full rows)
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const hasMore = categories.length > limit;
  const displayed = expanded ? categories : categories.slice(0, limit);

  return (
    <section className="mx-auto max-w-7xl px-4 pb-14">
      <div className="mb-4 flex items-center gap-3">
        <h2 className="text-xl font-bold tracking-tight">{t("Shop by category")}</h2>
        <span className="h-px flex-1 bg-border" />
        <Link to="/store" className="text-sm text-primary hover:underline">
          {t("All categories →")}
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {displayed.map((c: any) => (
          <Link
            key={c.id}
            to="/store"
            search={{ c: c.name }}
            className="group rounded-2xl border border-border bg-card px-4 py-6 text-center transition-all hover:-translate-y-1 hover:border-primary/60 hover:card-glow"
          >
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <CategoryIcon name={c.name} iconUrl={c.icon_url} className="h-7 w-7" />
            </span>
            <h3 className="mt-3 text-sm font-semibold group-hover:text-primary">{t(c.name)}</h3>
            <p className="text-xs text-muted-foreground">{countFor(c.id)} {t("products")}</p>
          </Link>
        ))}

        {hasMore && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="group flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-4 py-6 text-center transition-all hover:border-primary/60 hover:bg-card"
          >
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
              {expanded ? (
                <ChevronUp className="h-5 w-5" />
              ) : (
                <ChevronDown className="h-5 w-5" />
              )}
            </span>
            <h3 className="mt-3 text-sm font-semibold group-hover:text-primary">
              {expanded ? t("Show less") : t("More categories")}
            </h3>
            <p className="text-xs text-muted-foreground">
              {expanded
                ? t("Hide extra categories")
                : t("+{count} more", { count: Math.max(0, categories.length - limit) })}
            </p>
          </button>
        )}
      </div>
    </section>
  );
}

const PAGE_SIZE = 12;

function FeaturedSection({ products }: { products: StoreProduct[] }) {
  const t = useT();
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = products.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const go = (p: number) => {
    setPage(p);
    document.getElementById("featured-products")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Compact page list: 1 … 4 5 6 … 10
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - current) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }

  return (
    <section id="featured-products" className="mx-auto max-w-7xl scroll-mt-24 px-4 pb-20">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Sparkles className="h-4 w-4" />
        </span>
        <h2 className="text-xl font-bold tracking-tight">{t("Featured Products")}</h2>
        <span className="h-px flex-1 bg-border" />
        <Link to="/store" className="text-sm text-primary hover:underline">
          {t("View All →")}
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={current === 1}
            onClick={() => go(current - 1)}
            aria-label={t("Previous")}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:border-primary/60 disabled:opacity-40"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          {nums.map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="px-1 text-muted-foreground">…</span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => go(n)}
                aria-current={n === current ? "page" : undefined}
                className={`h-11 min-w-11 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                  n === current
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:border-primary/60"
                }`}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            disabled={current === pages}
            onClick={() => go(current + 1)}
            aria-label={t("Next")}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:border-primary/60 disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </nav>
      )}
    </section>
  );
}
