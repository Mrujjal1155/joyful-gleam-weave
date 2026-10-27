import { Link } from "@tanstack/react-router";
import { Eye, ShieldCheck, ShoppingCart, Star, Zap } from "lucide-react";
import { ProductImage } from "@/components/ProductImage";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/lib/prefs";
import { useT } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { toast } from "sonner";
import { metaEvent } from "@/components/MetaPixel";

export type StoreProduct = {
  id: string;
  name: string;
  emoji?: string | null;
  description?: string | null;
  price: number;
  old_price?: number | null;
  image_url?: string | null;
  delivery_time?: string | null;
  badge?: string | null;
  delivery_type: string;
  stock?: number;
  sold?: number;
  slug?: string;
};

export function discountPct(p: StoreProduct) {
  const old = Number(p.old_price ?? 0);
  if (!old || old <= Number(p.price)) return 0;
  return Math.round(((old - Number(p.price)) / old) * 100);
}

export function ProductCard({ product }: { product: StoreProduct }) {
  const t = useT();
  const off = discountPct(product);
  const { money, usd, currency } = usePrefs();
  const { add } = useCart();
  const auto = product.delivery_type === "auto";
  const sold = Number(product.sold ?? 0);
  const stock = Number(product.stock ?? 0);
  const outOfStock = auto && stock <= 0;

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/60 hover:card-glow">
      <Link
        to="/store/$id"
        params={{ id: product.slug ?? product.id }}
        search={{ buy: false }}
        className="relative block aspect-[4/3] overflow-hidden bg-secondary/60"
      >
        <ProductImage
          src={product.image_url}
          alt={product.name}
          className="h-full w-full"
          imgClassName={`transition-transform duration-500 group-hover:scale-105${outOfStock ? " grayscale" : ""}`}
        />

        {/* top badge row */}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          {off > 0 ? (
            <span className="rounded-full bg-destructive px-2.5 py-1 text-[11px] font-bold text-destructive-foreground shadow">
              -{off}%
            </span>
          ) : (
            <span />
          )}
          {product.badge ? (
            <span className="rounded-full border border-border/70 bg-background/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-foreground backdrop-blur">
              {t(product.badge)}
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-sm font-bold leading-snug">{t(product.name)}</h3>

        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} className="h-3.5 w-3.5 fill-warning text-warning" />
          ))}
          {sold > 0 && <span className="ml-1.5 text-success">↗ {sold}+ {t("sold")}</span>}
        </div>

        <p className="inline-flex items-center gap-1.5 text-xs text-success">
          <ShieldCheck className="h-3.5 w-3.5" />
          {product.delivery_time ? t(product.delivery_time) : auto ? t("Instant delivery") : t("Manual delivery")}
        </p>

        {auto ? (
          <p className={`text-xs font-semibold ${stock > 0 ? "text-muted-foreground" : "text-destructive"}`}>
            {stock > 0 ? t("Available: {n} units", { n: stock }) : t("Out of stock")}
          </p>
        ) : null}

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-xl font-extrabold text-primary">{money(product.price)}</span>
          {product.old_price ? (
            <span className="text-sm text-muted-foreground line-through">{money(product.old_price)}</span>
          ) : null}
          {currency !== "USD" ? (
            <span className="w-full text-[11px] text-muted-foreground">≈ {usd(product.price)} USD</span>
          ) : null}
        </div>

        <div className="mt-auto flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="secondary" className="w-full rounded-lg sm:min-w-0 sm:flex-1">
              <Link to="/store/$id" params={{ id: product.slug ?? product.id }} search={{ buy: false }}>
                <Eye className="h-4 w-4 shrink-0" /> <span className="truncate">{t("View Details")}</span>
              </Link>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="shrink-0 rounded-lg"
              aria-label={t("Add to cart")}
              onClick={() => {
                add({ id: product.id, name: product.name, price: product.price, image_url: product.image_url ?? null });
                metaEvent("AddToCart", {
                  content_ids: [product.id],
                  content_name: product.name,
                  content_type: "product",
                  value: Number(product.price ?? 0),
                  currency: "USD",
                });
                toast.success(t("Added to cart"));
              }}
            >
              <ShoppingCart className="h-4 w-4" />
            </Button>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold ${
                auto ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
              }`}
            >
              <Zap className="h-3 w-3" /> {auto ? t("Instant") : t("Manual")}
            </span>
          </div>
          <Button asChild size="sm" className="w-full rounded-lg">
            <Link to="/store/$id" params={{ id: product.slug ?? product.id }} search={{ buy: true }}>
              <ShoppingCart className="h-4 w-4 shrink-0" /> <span className="truncate">{t("Buy Now")}</span>
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
