import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";

import { listProducts, MARGIN, type QorixProduct } from "@/lib/qorix.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "QORIX Store — Instant Digital Subscriptions" },
      {
        name: "description",
        content:
          "Buy streaming, gaming and software subscriptions at instant-delivery prices. Verified stock, automatic delivery, 24/7 support.",
      },
      { property: "og:title", content: "QORIX Store — Instant Digital Subscriptions" },
      {
        property: "og:description",
        content: "Instant delivery digital subscriptions with live stock and automatic delivery.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function sell(p: QorixProduct) {
  return (p.price * MARGIN).toFixed(2);
}

function Home() {
  const fetchProducts = useServerFn(listProducts);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);

  const { data, isPending, isError } = useQuery({
    queryKey: ["products"],
    queryFn: () => fetchProducts({ data: {} }),
    staleTime: 60_000,
  });

  const products = useMemo(() => {
    const all = data?.products ?? [];
    const q = search.trim().toLowerCase();
    return all.filter((p) => {
      if (category && p.category_id !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, search, category]);

  return (
    <div>
      <section className="border-b border-border bg-[radial-gradient(ellipse_at_top,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_60%)]">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-primary" /> Live stock · Instant delivery
          </span>
          <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">
            Premium digital subscriptions,
            <span className="text-primary"> delivered in seconds</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
            Streaming, music, gaming and productivity accounts — automatically delivered right
            after checkout, with warranty and real-time stock.
          </p>
          <div className="mx-auto mt-8 flex max-w-md items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products…"
              className="w-full rounded-lg border border-input bg-card px-4 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        {(data?.categories?.length ?? 0) > 0 && (
          <div className="mb-8 flex flex-wrap gap-2">
            <button
              onClick={() => setCategory(null)}
              className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                category === null
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              All
            </button>
            {data?.categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                  category === c.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {c.emoji ? `${c.emoji} ` : ""}
                {c.name}
              </button>
            ))}
          </div>
        )}

        {isPending && <p className="text-muted-foreground">Loading catalogue…</p>}
        {(isError || (data && !data.ok)) && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
            Catalogue unavailable: {data?.error ?? "connection problem"}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <article
              key={p.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/60"
            >
              {p.image_url ? (
                <img
                  src={p.image_url}
                  alt={p.name}
                  loading="lazy"
                  className="h-40 w-full object-cover"
                />
              ) : (
                <div className="h-40 w-full bg-secondary" />
              )}
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold leading-tight">{p.name}</h2>
                  <span className="shrink-0 text-lg font-bold text-primary">${sell(p)}</span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                  {p.description}
                </p>
                <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                  {p.category_name && (
                    <span className="rounded-full bg-secondary px-2 py-0.5">
                      {p.category_name}
                    </span>
                  )}
                  {p.in_stock ? (
                    <span className="text-primary">In stock ({p.stock})</span>
                  ) : (
                    <span className="text-destructive">Out of stock</span>
                  )}
                </div>
                <Link
                  to="/product/$id"
                  params={{ id: p.id }}
                  className="mt-4 inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  Buy now
                </Link>
              </div>
            </article>
          ))}
        </div>

        {!isPending && products.length === 0 && (
          <p className="text-muted-foreground">No products match your search.</p>
        )}
      </section>
    </div>
  );
}
