import { useT } from "@/lib/i18n";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { StoreProduct } from "@/components/ProductCard";
import { Radar, Search, ShieldCheck, ShoppingBag, Zap } from "lucide-react";

export type HeroItem = {
  id?: string;
  name: string;
  image_url?: string | null;
  accent?: string | null;
};

const SWEEP_SECONDS = 6;

type Blip = { id: string; name: string; src: string; x: number; y: number; angle: number };

/** Place every unique product logo on the radar, spread with a golden-angle spiral. */
function buildBlips(items: HeroItem[], products: StoreProduct[]): Blip[] {
  const seen = new Set<string>();
  const pool: { id: string; name: string; src: string }[] = [];
  for (const p of [...items, ...products] as any[]) {
    const src = (p.image_url ?? "").trim();
    if (!src || seen.has(src)) continue;
    seen.add(src);
    pool.push({ id: String(p.id ?? p.name), name: p.name, src });
    if (pool.length >= 16) break;
  }
  const n = pool.length;
  return pool.map((p, i) => {
    const angle = (i * 137.508) % 360; // degrees, 0 = 12 o'clock, clockwise
    const r = 18 + 26 * Math.sqrt((i + 0.5) / Math.max(n, 1)); // % of box from center
    const rad = (angle * Math.PI) / 180;
    return { ...p, angle, x: 50 + r * Math.sin(rad), y: 50 - r * Math.cos(rad) };
  });
}

export function HeroAnimation({
  items = [],
  products = [],
}: {
  items?: HeroItem[];
  products?: StoreProduct[];
}) {
  const t = useT();
  const blips = buildBlips(items, products);

  return (
    <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-card/40 p-6 sm:p-10">
      <div className="relative z-10 grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
        {/* copy */}
        <div className="min-w-0 max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <Radar className="h-3.5 w-3.5" /> {t("Scanning the best digital deals")}
          </span>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            {t("Every premium tool.")}
            <span className="block text-primary">{t("One trusted store.")}</span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t("AI, design, video, productivity and more — genuine subscriptions at the lowest price, delivered automatically after payment.")}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="rounded-full px-7 shadow-lg shadow-primary/30">
              <Link to="/store">
                <ShoppingBag className="h-4 w-4" /> {t("Browse Products")}
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-7">
              <Link to="/track">
                <Search className="h-4 w-4" /> {t("Track Order")}
              </Link>
            </Button>
          </div>
          <dl className="mt-8 grid max-w-md grid-cols-3 gap-4 border-t border-border pt-6">
            <div>
              <dt className="text-xs text-muted-foreground">{t("Products")}</dt>
              <dd className="text-xl font-bold">{products.length || "—"}+</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs text-muted-foreground"><Zap className="h-3 w-3" />{t("Delivery")}</dt>
              <dd className="text-xl font-bold">{t("Instant")}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs text-muted-foreground"><ShieldCheck className="h-3 w-3" />{t("Payment")}</dt>
              <dd className="text-xl font-bold">{t("Secure")}</dd>
            </div>
          </dl>
        </div>

        {/* radar — faint background layer on mobile, side column on desktop */}
        <div className="pointer-events-none absolute inset-0 z-0 flex items-start justify-center overflow-hidden opacity-[0.55] blur-[0.5px] lg:pointer-events-auto lg:static lg:z-auto lg:items-center lg:overflow-visible lg:opacity-100 lg:blur-none">
          <div className="relative mx-auto aspect-square w-full max-w-[620px] -translate-y-2 lg:max-w-[460px] lg:translate-y-0">
          <div className="absolute inset-0 rounded-full border border-primary/30 bg-[radial-gradient(circle,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_70%)]" />
          {[0.25, 0.5, 0.75].map((s) => (
            <div
              key={s}
              className="absolute rounded-full border border-primary/20"
              style={{ inset: `${(1 - s) * 50}%` }}
            />
          ))}
          <div className="absolute inset-x-0 top-1/2 h-px bg-primary/15" />
          <div className="absolute inset-y-0 left-1/2 w-px bg-primary/15" />

          {/* rotating sweep */}
          <div
            className="radar-sweep absolute inset-0 rounded-full"
            style={{
              animationDuration: `${SWEEP_SECONDS}s`,
              background:
                "conic-gradient(from 0deg, color-mix(in oklab, var(--primary) 45%, transparent) 0deg, transparent 60deg, transparent 360deg)",
              maskImage: "radial-gradient(circle, black 70%, transparent 71%)",
            }}
          >
            <div className="absolute left-1/2 top-0 h-1/2 w-0.5 -translate-x-1/2 bg-primary shadow-[0_0_12px_var(--primary)]" />
          </div>

          {/* mapped products */}
          {blips.map((b) => (
            <Link
              key={b.id}
              to="/store"
              search={{ q: b.name }}
              title={b.name}
              className="radar-blip absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${b.x}%`,
                top: `${b.y}%`,
                animationDuration: `${SWEEP_SECONDS}s`,
                animationDelay: `${(b.angle / 360) * SWEEP_SECONDS - SWEEP_SECONDS}s`,
              }}
            >
              <span className="radar-ping absolute inset-0 rounded-xl border-2 border-primary" style={{ animationDuration: `${SWEEP_SECONDS}s`, animationDelay: "inherit" }} />
              <img
                src={b.src}
                alt={b.name}
                loading="eager"
                className="relative h-10 w-10 rounded-xl border border-border bg-card object-cover shadow-lg sm:h-12 sm:w-12"
              />
            </Link>
          ))}

          <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-[0_0_16px_var(--primary)]" />
          </div>
        </div>
      </div>
    </section>
  );
}
