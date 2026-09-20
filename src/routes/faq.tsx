import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, ChevronUp, HelpCircle, MessageCircleQuestion } from "lucide-react";
import { StoreShell } from "@/components/StoreShell";
import { useSiteContent } from "@/lib/use-site-content";
import { useT } from "@/lib/i18n";
import { siteCards } from "@/lib/site-content";
import { productionUrlFor } from "@/lib/site-url";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "FAQ — Lovable Credit" },
      {
        name: "description",
        content:
          "Answers about payment, delivery, warranty and support at lovableCredit.com — Binance Pay, USDT, instant delivery and more.",
      },
      { property: "og:title", content: "FAQ — Lovable Credit" },
      {
        property: "og:description",
        content: "Payment, delivery, warranty and support questions answered.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: productionUrlFor("/faq") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/faq") }],
  }),
  component: FaqPage,
});

function FaqPage() {
  const { tv, site } = useSiteContent();
  const t = useT();
  const title = tv("site_page_faq_title") || t("Frequently asked questions");
  const sub = tv("site_page_faq_sub") || t("Payment, delivery, warranty and support — answered.");
  const items = siteCards(site, "site_page_faq_items");
  const [openId, setOpenId] = useState<string | null>(items[0]?.title ?? null);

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
            <HelpCircle className="h-3.5 w-3.5" /> {t("Help center")}
          </span>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">{title}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{sub}</p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            {t("No questions have been added yet.")}
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const isOpen = openId === item.title;
              return (
                <div
                  key={item.title}
                  className={`overflow-hidden rounded-2xl border transition ${
                    isOpen ? "border-primary/40 bg-card" : "border-border bg-card hover:border-primary/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : item.title)}
                    className="flex w-full items-start justify-between gap-4 p-4 text-left sm:p-5"
                    aria-expanded={isOpen}
                  >
                    <span className="text-sm font-semibold sm:text-base">{t(item.title)}</span>
                    <span
                      className={`mt-0.5 shrink-0 rounded-lg p-1 transition ${
                        isOpen ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-border/60 px-4 pb-5 pt-3 sm:px-5">
                      <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">{t(item.text)}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Contact CTA */}
      <section className="border-t border-border bg-card/40">
        <div className="mx-auto max-w-4xl px-4 py-12 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <MessageCircleQuestion className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">{t("Still have a question?")}</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            {t("Reach us on Telegram for the fastest reply — average response time under 30 minutes.")}
          </p>
          <div className="mt-6 flex flex-col flex-wrap items-center justify-center gap-3 sm:flex-row">
            <a
              href="https://t.me/vibexAcademybd"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              {t("Telegram support")}
            </a>
            <Link
              to="/account"
              className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold transition hover:border-primary/50"
            >
              {t("Contact page")}
            </Link>
          </div>
        </div>
      </section>
    </StoreShell>
  );
}
