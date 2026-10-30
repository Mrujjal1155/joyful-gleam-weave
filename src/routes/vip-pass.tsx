import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import heroImg from "@/assets/vip-pass-hero.jpg";
import { BrandLogo } from "@/components/BrandLogo";
import { useSiteContent } from "@/lib/use-site-content";
import { supabase } from "@/integrations/supabase/client";
import { getVipOfferMap } from "@/lib/vip.functions";
import { VIP_MARQUEE, VIP_OFFERS, VIP_UNAVAILABLE_TEXT, type VipOffer } from "@/lib/vip-offers";

export const Route = createFileRoute("/vip-pass")({
  head: () => ({
    meta: [
      { title: "VIP Product Pass — Insider-exclusive AI tool offers" },
      { name: "description", content: "Your Product Pass is ready. Buy insider-exclusive AI tools like Lovable, ElevenLabs, Gamma and Google AI Pro with instant delivery." },
      { property: "og:title", content: "VIP Product Pass — Insider-exclusive offers" },
      { property: "og:description", content: "Insider-exclusive AI tool offers with instant automatic delivery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VipPassPage,
});

function useSession() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session)).catch(() => {});
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSignedIn(!!s));
    return () => sub.subscription.unsubscribe();
  }, []);
  return signedIn;
}

function VipPassPage() {
  const { v } = useSiteContent();
  const signedIn = useSession();
  const navigate = useNavigate();
  const { data: map = {} } = useQuery({ queryKey: ["vip-offer-map"], queryFn: () => getVipOfferMap(), staleTime: 30_000 });
  const insider = VIP_OFFERS.filter((o) => o.section === "insider");
  const annual = VIP_OFFERS.filter((o) => o.section === "annual");
  const logo = <BrandLogo src={v("site_brand_logo")} name={v("site_brand_name")} className="h-10 w-auto object-contain" textClassName="text-2xl font-bold" />;

  return (
    <div className="vip-theme min-h-dvh overflow-x-hidden">
      {/* floating pill header */}
      <header className="sticky top-4 z-40 mx-auto mt-6 w-[calc(100%-2rem)] max-w-[1390px]">
        <div className="flex items-center justify-between rounded-full px-6 py-3 backdrop-blur-xl sm:px-14" style={{ background: "color-mix(in oklab, var(--vip-bg) 70%, transparent)", boxShadow: "0 10px 40px -20px var(--vip-glow)" }}>
          <Link to="/" className="flex items-center">{logo}</Link>
          {signedIn ? (
            <button onClick={() => void supabase.auth.signOut()} className="shrink-0 whitespace-nowrap rounded-full border-2 px-6 py-2.5 text-base font-semibold sm:px-10 sm:py-3" style={{ background: "var(--vip-orange)", borderColor: "var(--vip-ink)", color: "var(--primary-foreground)" }}>Sign out</button>
          ) : (
            <Link to="/auth" className="shrink-0 whitespace-nowrap rounded-full border-2 px-6 py-2.5 text-base font-semibold sm:px-10 sm:py-3" style={{ background: "var(--vip-orange)", borderColor: "var(--vip-ink)", color: "var(--primary-foreground)" }}>Sign in</Link>
          )}
        </div>
      </header>

      {/* hero */}
      <section className="mx-auto grid max-w-[1650px] items-center gap-8 px-6 pt-10 md:grid-cols-2 md:px-36">
        <div className="pb-6">
          <div className="mb-5">{logo}</div>
          <h1 className="text-4xl font-bold tracking-tight md:text-[46px]">Your Product Pass is ready!</h1>
          <p className="mt-8 text-xl" style={{ color: "var(--vip-muted)" }}>Claim your offer codes by claiming the offers below.</p>
          <p className="mt-6 text-xl" style={{ color: "var(--vip-muted)" }}>You must claim each offer to secure your code.</p>
        </div>
        <div className="flex justify-center">
          <img src={heroImg} alt="VIP Product Pass badges" width={1024} height={1024} className="w-full max-w-[640px] mix-blend-multiply [mask-image:radial-gradient(closest-side,black_80%,transparent)]" />
        </div>
      </section>

      {/* brand marquee */}
      <div className="relative mt-6 overflow-hidden py-6">
        <div className="vip-marquee flex w-max gap-16 whitespace-nowrap text-5xl font-bold" style={{ color: "var(--vip-tan)" }}>
          {[...VIP_MARQUEE, ...VIP_MARQUEE].map((b, i) => <span key={i}>{b}</span>)}
        </div>
      </div>

      {/* insider offers */}
      <section className="mx-4 mt-16 rounded-[48px] px-4 pb-24 pt-16 md:mx-[72px]" style={{ background: "var(--vip-panel)" }}>
        <h2 className="text-center text-5xl font-bold tracking-tight md:text-7xl">Insider-exclusive offers</h2>
        <div className="mx-auto mt-16 grid max-w-[1400px] gap-x-12 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
          {insider.map((o) => <OfferCard key={o.slot} offer={o} productId={map[o.slot]} onBuy={(id) => void navigate({ to: "/checkout", search: { id, qty: 1, step: "details" } as never })} />)}
        </div>
        <div className="mt-20 text-center">
          <p className="text-2xl font-semibold">Want every offer?</p>
          <Link to="/store" className="mt-6 inline-block rounded-full border-2 px-28 py-5 text-2xl font-bold" style={{ background: "var(--vip-orange)", borderColor: "var(--vip-ink)", boxShadow: "0 6px 0 var(--vip-ink)" }}>Upgrade to Insider</Link>
        </div>
      </section>

      {/* annual offers */}
      <section className="px-4 pb-24 pt-20">
        <h2 className="text-center text-5xl font-bold tracking-tight md:text-7xl">Annual + Insider offers</h2>
        <div className="mx-auto mt-16 flex max-w-[1400px] flex-wrap justify-center gap-x-12 gap-y-14">
          {annual.map((o) => (
            <div key={o.slot} className="w-full md:w-[calc(50%-1.5rem)] lg:w-[calc(33.333%-2rem)]">
              <OfferCard offer={o} productId={map[o.slot]} annual onBuy={(id) => void navigate({ to: "/checkout", search: { id, qty: 1, step: "details" } as never })} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function BrandMark({ offer }: { offer: VipOffer }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="flex min-h-12 items-center gap-3">
      {offer.icon && !broken ? (
        <img src={`https://cdn.simpleicons.org/${offer.icon}`} alt="" className="h-9 w-9 shrink-0" loading="lazy" onError={() => setBroken(true)} />
      ) : null}
      <span className="min-w-0 pr-14 text-[26px] sm:text-[30px] font-bold leading-tight tracking-tight" style={offer.color ? { color: offer.color } : undefined}>{offer.brand}</span>
    </div>
  );
}

function Badge({ kind }: { kind: VipOffer["badge"] }) {
  if (!kind || (kind !== "new" && kind !== "almost" && kind !== "unavailable")) return null;
  const isNew = kind === "new";
  const label = isNew ? "NEW" : kind === "almost" ? "ALMOST GONE" : "TEMPORARILY UNAVAILABLE";
  return (
    <div className="pointer-events-none absolute -right-6 -top-10 z-10 h-32 w-32 drop-shadow-[0_0_0_var(--vip-ink)]">
      <div className="vip-star absolute inset-0" style={{ background: "var(--vip-ink)" }} />
      <div className="vip-star absolute inset-[2px] flex items-center justify-center" style={{ background: isNew ? "var(--vip-star)" : "var(--vip-cream-star)" }}>
        <span className={`vip-marker rotate-[28deg] text-center leading-tight ${isNew ? "text-3xl" : kind === "almost" ? "text-xl" : "w-24 text-[11px]"}`}>{label}</span>
      </div>
    </div>
  );
}

function OfferCard({ offer, productId, annual, onBuy }: { offer: VipOffer; productId?: string | undefined; annual?: boolean; onBuy: (id: string) => void }) {
  const unavailable = offer.badge === "unavailable";
  const strong = !annual || unavailable;
  return (
    <div className="relative h-full">
      <Badge kind={offer.badge} />
      <div
        className="flex h-full flex-col overflow-hidden rounded-[30px] border-2"
        style={{
          borderColor: strong ? "var(--vip-ink)" : "var(--vip-tan)",
          background: annual && !unavailable ? "var(--card)" : "var(--card)",
          boxShadow: strong ? `0 6px 0 ${offer.featured ? "var(--vip-glow)" : "var(--vip-ink)"}` : undefined,
        }}
      >
        <div className="flex-1 px-8 pb-8 pt-9">
          <BrandMark offer={offer} />
          <h3 className="mt-6 text-[22px] font-bold leading-snug">{offer.title}</h3>
          <p className="mt-2 text-lg leading-relaxed" style={{ color: "var(--vip-muted)" }}>{offer.description}</p>
          {offer.note ? <p className="mt-3 text-sm" style={{ color: "var(--vip-muted)" }}>{offer.note}</p> : null}
        </div>
        <div className="vip-dots" />
        <div className="flex min-h-[88px] flex-wrap items-center justify-between gap-3 px-6 py-5" style={{ background: annual && !unavailable ? "linear-gradient(to bottom, var(--card), var(--vip-card-foot))" : "var(--vip-card-foot)" }}>
          {unavailable ? (
            <p className="text-lg leading-snug">{VIP_UNAVAILABLE_TEXT}</p>
          ) : (
            <>
              <span className="vip-marker whitespace-nowrap text-[24px] uppercase leading-none">{offer.value}</span>
              <button
                type="button"
                disabled={!productId}
                onClick={() => productId && onBuy(productId)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-primary px-4 py-2 text-base font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                title={productId ? undefined : "Not available yet"}
              >
                Buy now <ChevronRight className="h-4 w-4" strokeWidth={3} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
