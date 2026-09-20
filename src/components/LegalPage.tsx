import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { StoreShell } from "@/components/StoreShell";
import { useSiteContent } from "@/lib/use-site-content";
import { useT } from "@/lib/i18n";

type Props = {
  titleKey: string;
  bodyKey: string;
  badge: string;
};

/** Renders an admin-editable legal page.
 *  Body format: blank line = new paragraph. A short line that ends without a
 *  full stop (e.g. "1. Payments") is rendered as a section heading. */
export function LegalPage({ titleKey, bodyKey, badge }: Props) {
  const { v, site } = useSiteContent();
  const t = useT();
  const brand = v("site_brand_name") || "Lovable Credit";
  const title = t(v(titleKey), { brand });
  const email = v("site_contact_email");

  const blocks = v(bodyKey)
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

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
        <div className="relative mx-auto max-w-3xl px-4 py-12 text-center sm:py-16">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" /> {t(badge)}
          </span>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">{title.replace("{brand}", brand)}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {t("Last updated")}: {new Date().toLocaleDateString("en-GB", { year: "numeric", month: "long" })}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-10">
        <div className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-8">
          {blocks.map((block, i) => {
            const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
            const [first = "", ...rest] = lines;
            const isHeading = rest.length > 0 && first.length < 80;
            return (
              <div key={i} className="space-y-2">
                {isHeading ? (
                  <h2 className="text-base font-semibold sm:text-lg">{t(first).replace("{brand}", brand)}</h2>
                ) : null}
                {(isHeading ? rest : lines).map((line, j) => (
                  <p key={j} className="text-sm leading-relaxed text-muted-foreground">
                    {t(line).replace("{brand}", brand)}
                  </p>
                ))}
              </div>
            );
          })}
          {!blocks.length && site ? (
            <p className="text-sm text-muted-foreground">{t("This page has not been published yet.")}</p>
          ) : null}
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-card/50 p-5 text-center">
          <p className="text-sm text-muted-foreground">
            {t("Questions about this policy? Our support team replies around the clock.")}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            {email ? (
              <a
                href={`mailto:${email}`}
                className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                {t("Email support")}
              </a>
            ) : null}
            <Link
              to="/faq"
              className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-semibold transition hover:border-primary/50"
            >
              {t("Read the FAQ")}
            </Link>
          </div>
        </div>
      </section>
    </StoreShell>
  );
}
