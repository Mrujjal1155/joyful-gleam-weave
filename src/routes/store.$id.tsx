import { activeTier, bulkDiscount, tierUnitPrice, type BulkTier } from "@/lib/bulk-discount";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { plainRich } from "@/lib/bot/richtext";

import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Headphones,
  Link2 as LinkIcon,
  Minus,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
  Zap,
} from "lucide-react";

import { getStoreProduct } from "@/lib/store.functions";
import { ProductImage } from "@/components/ProductImage";
import { useT } from "@/lib/i18n";
import { StoreShell } from "@/components/StoreShell";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { usePrefs } from "@/lib/prefs";
import { productionUrlFor } from "@/lib/site-url";



export const Route = createFileRoute("/store/$id")({
  loader: async ({ params, location }) => {
    let product: Awaited<ReturnType<typeof getStoreProduct>> | null = null;
    try {
      product = await getStoreProduct({ data: { id: params.id, resolve: true } });
    } catch {
      return { product: null };
    }
    // Old id URLs (and any non-canonical slug) permanently move to the descriptive slug.
    if (product.slug && product.slug !== params.id) {
      const buy = (location.search as { buy?: boolean } | undefined)?.buy === true;
      throw redirect({ to: "/store/$id", params: { id: product.slug }, search: { buy }, statusCode: 301 });
    }
    return { product };
  },
  head: ({ params, loaderData }) => {
    const p = loaderData?.product ?? null;
    const url = productionUrlFor(`/store/${p?.slug ?? params.id}`);
    const name = (p?.name ?? "Product").trim();
    const title = p ? `${name} — Buy at Best Price in Bangladesh | Lovable Credit` : "Product unavailable | Lovable Credit";
    const desc = `Buy ${name} at Lovable Credit at the best price in Bangladesh, with instant delivery after payment.`;
    const image = p?.image_url && /^https:\/\//.test(p.image_url) ? p.image_url : null;

    const meta: Record<string, string>[] = [
      { title },
      { name: "description", content: desc },
      { property: "og:title", content: title },
      { property: "og:description", content: desc },
      { property: "og:type", content: "product" },
      { name: "twitter:card", content: image ? "summary_large_image" : "summary" },
      { property: "og:url", content: url },
    ];
    if (image) {
      meta.push({ property: "og:image", content: image });
      meta.push({ name: "twitter:image", content: image });
    }

    const scripts = p
      ? [
          {
            type: "application/ld+json",
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Product",
                  name: p.name,
                  description: desc,
                  ...(image ? { image: [image] } : {}),
                  sku: p.id,
                  brand: { "@type": "Brand", name: p.name },
                  offers: {
                    "@type": "Offer",
                    url,
                    priceCurrency: "BDT",
                    price: (Math.round(Number(p.price ?? 0) * Number(p.bdt_rate || 130) * 100) / 100).toFixed(2),
                    availability:
                      Number((p as any).stock ?? 0) <= 0
                        ? "https://schema.org/OutOfStock"
                        : "https://schema.org/InStock",
                    seller: { "@id": "https://lovablecredit.com/#organization" },
                  },
                },
                {
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Home", item: productionUrlFor("/") },
                    { "@type": "ListItem", position: 2, name: "Products", item: productionUrlFor("/store") },
                    { "@type": "ListItem", position: 3, name: p.name, item: url },
                  ],
                },
              ],
            }),
          },
        ]
      : [];

    return { meta, links: [{ rel: "canonical", href: url }], scripts };
  },
  validateSearch: (search: Record<string, unknown>) => ({
    buy: search["buy"] === true || search["buy"] === "true" || search["buy"] === "1",
  }),
  component: ProductPage,
});

function ProductPage() {
  const t = useT();
  const { id: param } = Route.useParams();
  const id = Route.useLoaderData()?.product?.id ?? param;
  const { buy } = Route.useSearch();
  const navigate = useNavigate();
  const fetchProduct = useServerFn(getStoreProduct);

  const { data: product } = useQuery({
    queryKey: ["store-product", id],
    queryFn: () => fetchProduct({ data: { id } }),
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  });

  const [qty, setQty] = useState(1);
  const { money, usd, currency } = usePrefs();

  const bulkTiers = ((product as { bulk_tiers?: BulkTier[] } | undefined)?.bulk_tiers ?? []) as BulkTier[];
  const basePrice = Number(product?.price ?? 0);
  const bulkNow = activeTier(bulkTiers, qty, basePrice);
  const total = Math.round((basePrice * qty - bulkDiscount(bulkTiers, qty, basePrice)) * 100) / 100;
  const stock = Number((product as any)?.stock ?? 0);
  const auto = product?.delivery_type === "auto";
  const oldPrice = Number(product?.old_price ?? 0);
  const off = oldPrice > Number(product?.price ?? 0) ? Math.round(((oldPrice - Number(product?.price)) / oldPrice) * 100) : 0;
  const sold = Number((product as any)?.sold ?? 0);
  const inStock = auto ? stock > 0 : true;
  const claimed = stock + sold > 0 ? Math.round((sold / (stock + sold)) * 100) : 0;

  const startCheckout = () => void navigate({ to: "/checkout", search: { id, qty, step: "details" } });

  useEffect(() => {
    if (buy) startCheckout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buy]);

  function copy(v: string) {
    navigator.clipboard.writeText(v);
    toast.success("Copied");
  }


  return (
    <StoreShell>
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <Link
          to="/store"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {t("Back to Products")}
        </Link>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8">
          {/* Independent desktop column; contents preserves mobile reading order. */}
          <div className="contents lg:block">
            <div className="order-1 min-w-0">
            <div className="relative overflow-hidden rounded-2xl border border-border bg-secondary/40">
              <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-start justify-between">
                <div className="flex flex-col gap-2">
                  {off > 0 && (
                    <span className="w-fit rounded-full bg-destructive px-2.5 py-1 text-xs font-bold text-destructive-foreground shadow">
                      -{off}% {t("OFF")}
                    </span>
                  )}
                  <span
                    className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${
                      inStock ? "bg-success/90 text-background" : "bg-destructive text-destructive-foreground"
                    }`}
                  >
                    {inStock ? t("In Stock") : t("Out of Stock")}
                  </span>
                </div>
                {product?.badge && (
                  <span className="rounded-full border border-border/70 bg-background/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide backdrop-blur">
                    {product.badge}
                  </span>
                )}
              </div>
              <ProductImage
                src={product?.image_url}
                alt={product?.name ?? "Product"}
                className="aspect-[4/3] w-full bg-transparent"
                eager
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Share2 className="h-4 w-4" /> {t("Share:")}
              </span>
              <button
                type="button"
                onClick={() => copy(typeof window !== "undefined" ? window.location.href : "")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 transition-colors hover:border-primary/60 hover:text-foreground"
              >
                <LinkIcon className="h-3.5 w-3.5" /> {t("Copy link")}
              </button>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(productionUrlFor(`/store/${param}`))}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 transition-colors hover:border-primary/60 hover:text-foreground"
              >
                <Send className="h-3.5 w-3.5" /> {t("Telegram")}
              </a>
            </div>
            </div>
            <div className="order-3 min-w-0 space-y-5 lg:mt-6">
        {Array.isArray((product as any)?.details) && ((product as any).details as any[]).length > 0 && (
          <div className="border-t border-border pt-5">
            <h2 className="text-lg font-bold">{t("Product details")}</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {((product as any).details as { label: string; value: string }[]).map((d, i) => (
                <div key={`${d.label}-${i}`} className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t(d.label)}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                    {t(plainRich(d.value) ?? "")}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {(product?.important_note || product?.quick_guide) && (
          <div className="grid gap-5">
            {product?.important_note && (
              <div className="min-w-0 border-t border-border pt-5">
                <h2 className="text-lg font-bold">{t("Important")}</h2>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                  {t(plainRich(product.important_note) ?? "")}
                </p>
              </div>
            )}
            {product?.quick_guide && (
              <div className="min-w-0 border-t border-border pt-5">
                <h2 className="text-lg font-bold">{t("Quick Guide")}</h2>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                  {t(plainRich(product.quick_guide) ?? "")}
                </p>
              </div>
            )}
          </div>
        )}
            </div>
          </div>

          {/* Info */}
          <div className="order-2 min-w-0">
            <h1 className="break-words text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{product?.name ? t(product.name) : t("Loading…")}</h1>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Star key={i} className="h-4 w-4 fill-warning text-warning" />
                ))}
                <span className="ml-1 font-semibold text-foreground">5.0</span>
              </span>
              {sold > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs">
                  <Eye className="h-3.5 w-3.5" /> {sold}+ {t("sold so far")}
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              {oldPrice ? <span className="text-lg text-muted-foreground line-through">{money(oldPrice)}</span> : null}
              {oldPrice > Number(product?.price ?? 0) && (
                <span className="rounded-full bg-success/15 px-2.5 py-1 text-xs font-bold text-success">
                  {t("Save {amount}", { amount: money(oldPrice - Number(product?.price ?? 0)) })}
                </span>
              )}
            </div>

            {plainRich(product?.description) && (
              <div className="mt-4 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground">
                <p className="whitespace-pre-wrap break-words">{t(plainRich(product?.description) ?? "")}</p>
              </div>
            )}


            {product?.delivery_time ? (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-success/40 bg-success/10 px-3.5 py-1.5 text-sm font-semibold text-success">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {t(product.delivery_time)}
              </div>
            ) : null}

            <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {[
                product?.badge || "Premium Features",
                "Full Access",
                auto ? "Automatic Delivery" : "Manual Delivery",

              ].map((f) => (
                <span key={f} className="inline-flex items-center gap-2 text-success">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> <span className="text-foreground">{t(f)}</span>
                </span>
              ))}
            </div>

            {/* Stock meter */}
            <div className="mt-4 rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-success">
                  <span className="h-2 w-2 rounded-full bg-success" /> {t("Available: {n} units", { n: stock })}
                </span>
                <span className="inline-flex items-center gap-1.5 text-primary">
                  <span className="h-2 w-2 rounded-full bg-primary" /> {t("Sold: {n} units", { n: sold })}
                </span>
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-muted-foreground" /> {t("Total Stock: {n} units", { n: stock + sold })}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-success transition-all"
                  style={{ width: `${claimed}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{t("{n}% claimed", { n: claimed })}</span>
                <span className={inStock ? "text-success" : "text-destructive"}>
                  {inStock ? t("In stock") : t("Out of stock")}
                </span>
              </div>
            </div>

            {/* Quantity + price */}
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <span className="font-semibold">{t("Quantity:")}</span>
              <div className="inline-flex items-center rounded-xl border border-border">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  className="h-10 w-10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-semibold">{qty}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  className="h-10 w-10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                  onClick={() => setQty((q) => Math.min(auto ? Math.max(1, stock) : 10000, q + 1))}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {bulkTiers.length > 0 ? (
              <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">{t("Bulk discount")}</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {bulkTiers.map((tier) => {
                    const on = bulkNow?.min_qty === tier.min_qty;
                    return (
                      <button
                        key={tier.min_qty}
                        type="button"
                        onClick={() => setQty(Math.max(1, auto ? Math.min(tier.min_qty, Math.max(1, stock)) : tier.min_qty))}
                        className={`rounded-lg border p-2 text-left text-xs transition ${on ? "border-primary bg-primary/15" : "border-border bg-background/60 hover:border-primary/50"}`}
                      >
                        <span className="block font-semibold">{tier.min_qty}+ {t("accounts")}</span>
                        <span className="block text-primary">{money(tierUnitPrice(basePrice, tier))} / {t("each")}</span>
                        {tier.type === "percent" ? <span className="block text-muted-foreground">{tier.value}% off</span> : null}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">{t("Coupons cannot be combined with bulk discount.")}</p>
              </div>
            ) : null}

            <p className="mt-4 text-xs text-muted-foreground">{t("Total Price")}</p>
            <p className="text-2xl font-extrabold text-primary sm:text-3xl">{money(total)}</p>
            {currency !== "USD" ? (
              <p className="text-xs text-muted-foreground">≈ {usd(total)} USD</p>
            ) : null}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Button variant="secondary" size="lg" className="rounded-xl" onClick={startCheckout}>
                <ShoppingCart className="h-4 w-4" /> {t("Add to Cart")}
              </Button>
              <Button size="lg" className="rounded-xl" onClick={startCheckout}>
                <Zap className="h-4 w-4" /> {t("Buy Now")}
              </Button>
            </div>

            <p className="mt-5 text-xs font-semibold">{t("We accept")}:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                { label: "EPS", bg: "#1a4db8" },
                { label: "Nagad", bg: "#f60" },
                { label: "bKash", bg: "#e2136e" },
                { label: "Rocket", bg: "#8c3494" },
                { label: "Binance Pay", bg: "#f0b90b" },
                { label: "USDT BEP-20", bg: "#26a17b" },
                { label: "USDT TRC-20", bg: "#ff060a" },
              ].map((m) => (
                <span
                  key={m.label}
                  className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
                  style={{ backgroundColor: `${m.bg}18`, borderColor: `${m.bg}40`, color: m.bg }}
                >
                  {t(m.label)}
                </span>
              ))}
            </div>

            <div className="mt-5 space-y-3 rounded-2xl border border-border bg-card p-4 text-xs">
              <div className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p>
                  <span className="font-semibold text-foreground">{t("Check before purchase")}</span>
                  <br />
                  {t("Review the subscription details, terms and refund policy before placing an order.")}
                </p>
              </div>
              <div className="flex gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p>
                  <span className="font-semibold text-foreground">{t("Delivery")}</span>
                  <br />
                  {auto
                    ? t("Automatic delivery right after your payment is verified.")
                    : t("Manual delivery by our team, usually within a few hours.")}
                </p>
              </div>
              <div className="flex gap-2">
                <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p>
                  <span className="font-semibold text-foreground">{t("Customer support")}</span>
                  <br />
                  {t("Message us on Telegram any time — we reply 24/7.")}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 text-success">
                <ShieldCheck className="h-3.5 w-3.5" /> {t("Warranty included")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5" /> {auto ? "Instant" : "Fast"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> {t("100% Genuine")}
              </span>
            </div>
          </div>
        </div>







      </section>
    </StoreShell>
  );
}
