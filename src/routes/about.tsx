import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Clock, ShieldCheck, Truck, Zap, HeartHandshake } from "lucide-react";
import { StoreShell } from "@/components/StoreShell";
import { useSiteContent } from "@/lib/use-site-content";
import { siteCards } from "@/lib/site-content";
import { productionUrlFor } from "@/lib/site-url";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Us — Lovable Credit" },
      {
        name: "description",
        content:
          "Who we are, how we deliver premium AI tools and digital subscriptions instantly, and why thousands of customers trust lovableCredit.com.",
      },
      { property: "og:title", content: "About Us — Lovable Credit" },
      {
        property: "og:description",
        content: "Premium digital subscriptions, instant delivery, real warranty and 24/7 support.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: productionUrlFor("/about") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/about") }],
  }),
  component: AboutPage,
});

const STATS = [
  { value: "5,000+", label: "Orders delivered" },
  { value: "40+", label: "Products in catalogue" },
  { value: "< 30 min", label: "Average support reply" },
  { value: "24/7", label: "Support availability" },
];

const ICONS: Record<string, typeof Zap> = {
  genuine: BadgeCheck,
  instant: Zap,
  warranty: ShieldCheck,
  support: HeartHandshake,
};

function AboutPage() {
  const { v, site } = useSiteContent();
  const brand = v("site_brand_name") || "Lovable Credit";
  const title = (v("site_page_about_title") || "About {brand}").replaceAll("{brand}", brand);
  const points = siteCards(site, "site_page_about_points");

  return (
    <StoreShell>
      <section className="relative isolate overflow-hidden border-b border-border">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(65% 60% at 50% 0%, color-mix(in oklab, var(--primary) 14%, transparent), transparent 70%)",
          }}
        />
        <div className="relative mx-auto max-w-4xl px-4 py-14 text-center sm:py-20">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <Zap className="h-3.5 w-3.5" /> Instant digital delivery
          </span>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">{title}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {v("site_page_about_body")}
          </p>
        </div>
      </section>

      {/* Stats */}
      <section className="mx-auto max-w-5xl px-4 py-10">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STATS.map((s) => (
            <div
              key={s.label}
              className="rounded-2xl border border-border bg-card px-4 py-6 text-center transition hover:border-primary/50 hover:card-glow"
            >
              <p className="text-2xl font-extrabold text-primary sm:text-3xl">{s.value}</p>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Why choose us */}
      <section className="mx-auto max-w-5xl px-4 pb-10">
        <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">Why customers choose us</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm text-muted-foreground">
          Every order is handled with the same care — from a single subscription to a bulk reseller purchase.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {points.map((p, i) => {
            const key = p.title.toLowerCase();
            const FALLBACK = [BadgeCheck, Zap, ShieldCheck, HeartHandshake];
            const Icon: typeof Zap = key.includes("genuine")
              ? BadgeCheck
              : key.includes("instant")
                ? Zap
                : key.includes("warranty")
                  ? ShieldCheck
                  : key.includes("support")
                    ? HeartHandshake
                    : FALLBACK[i % 4] ?? BadgeCheck;
            return (
              <div
                key={p.title}
                className="group rounded-2xl border border-border bg-card p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:card-glow sm:p-6"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold">{p.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{p.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section className="border-t border-border bg-card/40">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">How it works</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { icon: Truck, step: "01", title: "Place your order", text: "Pick a product on the website or inside our Telegram bot and pay with Binance Pay, USDT (BEP-20/TRC-20) or EPS." },
              { icon: Zap, step: "02", title: "Payment verified", text: "Our system verifies your payment automatically — no screenshots, no waiting for manual approval in most cases." },
              { icon: ShieldCheck, step: "03", title: "Instant delivery", text: "Your account, key or activation code appears on the tracking page and lands in your inbox within seconds." },
            ].map((s) => (
              <div key={s.step} className="relative rounded-2xl border border-border bg-background p-5 sm:p-6">
                <span className="absolute right-4 top-4 text-3xl font-black text-primary/15">{s.step}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
                  <s.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-4 py-14 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
          <Clock className="h-6 w-6" />
        </span>
        <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">Ready to get started?</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          Browse the catalogue, pay in seconds and get your subscription delivered instantly — with warranty included.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/store"
            className="inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            Browse products
          </Link>
          <Link
            to="/track"
            className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold transition hover:border-primary/50"
          >
            Track an order
          </Link>
        </div>
      </section>
    </StoreShell>
  );
}
