import { useEffect, useState } from "react";
import { Check, Copy, Gift, Send, MessageCircle, X, ArrowRight } from "lucide-react";
import { useSiteContent } from "@/lib/use-site-content";
import { parseLinks } from "@/lib/site-content";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

/** Groups line format: Label|https://link|iconImageUrl(optional)|Button text(optional) */
type Group = { label: string; href: string; icon: string; cta: string };

function parseGroups(raw: string): Group[] {
  return parseLinks(raw)
    .map((l) => {
      const parts = l.extra ? l.extra.split("|").map((p) => p.trim()) : [];
      return {
        label: l.label,
        href: l.href,
        icon: parts[0] ?? "",
        cta: parts[1] ?? "",
      };
    })
    .filter((g) => g.label && g.href && g.href !== "#");
}

function FallbackIcon({ label }: { label: string }) {
  const l = label.toLowerCase();
  if (l.includes("whats")) return <MessageCircle className="h-5 w-5" />;
  if (l.includes("tele")) return <Send className="h-5 w-5" />;
  return <ArrowRight className="h-5 w-5" />;
}

export function WelcomePopup() {
  const t = useT();
  const { v } = useSiteContent();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const enabled = v("site_popup_enabled") === "1";
  const coupon = v("site_popup_coupon").trim();
  const groups = parseGroups(v("site_popup_groups"));
  const frequency = v("site_popup_frequency") || "session";
  const image = v("site_popup_image").trim();

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;
    const stamp = `${coupon}|${frequency}`;
    const key = "lc_popup_seen";
    if (frequency !== "always") {
      try {
        const seen = window.localStorage.getItem(key);
        const today = new Date().toISOString().slice(0, 10);
        const token = frequency === "daily" ? `${stamp}|${today}` : stamp;
        if (seen === token) return;
        window.localStorage.setItem(key, token);
      } catch {
        // Storage unavailable (private mode etc.) — show once per page load only.
      }
    }
    const t = window.setTimeout(() => setOpen(true), 900);
    return () => window.clearTimeout(t);
  }, [enabled, coupon, frequency]);

  if (!enabled || !open) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coupon);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        onClick={() => setOpen(false)}
        className="absolute inset-0 bg-background/70 backdrop-blur-sm"
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-2xl shadow-primary/20 duration-300 animate-in fade-in zoom-in-95">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-primary/60 to-primary" />

        <button
          type="button"
          aria-label="Close"
          onClick={() => setOpen(false)}
          className="absolute right-3 top-3 z-20 rounded-full border border-border/60 bg-background/80 p-1.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>

        {image ? (
          <img src={image} alt="" className="h-36 w-full object-cover" />
        ) : null}

        <div className="space-y-5 p-6">
          <div className="space-y-1.5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <Gift className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">{t(v("site_popup_title"))}</h2>
            {v("site_popup_message") ? (
              <p className="text-sm text-muted-foreground">{t(v("site_popup_message"))}</p>
            ) : null}
          </div>

          {coupon ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 rounded-xl border border-dashed border-primary/45 bg-primary/5 p-2.5">
                <code className="flex-1 truncate text-center text-lg font-black tracking-[0.18em] text-primary">
                  {coupon}
                </code>
                <Button size="sm" onClick={copy} className="shrink-0">
                  {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                  {copied ? t("Copied") : t("Copy")}
                </Button>
              </div>
              {v("site_popup_coupon_note") ? (
                <p className="text-center text-xs text-muted-foreground">{t(v("site_popup_coupon_note"))}</p>
              ) : null}
            </div>
          ) : null}

          {groups.length ? (
            <div className="space-y-2">
              {v("site_popup_groups_title") ? (
                <p className="text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t(v("site_popup_groups_title"))}
                </p>
              ) : null}
              {groups.map((g, i) => (
                <a
                  key={`${g.label}-${i}`}
                  href={g.href}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    "flex items-center gap-3 rounded-xl border border-border/70 bg-secondary/40 p-3",
                    "transition-all hover:border-primary/50 hover:bg-primary/8 hover:shadow-md hover:shadow-primary/10"
                  )}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/12 text-primary">
                    {g.icon ? (
                      <img src={g.icon} alt="" className="h-full w-full object-contain p-1" />
                    ) : (
                      <FallbackIcon label={g.label} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t(g.label)}</span>
                  <span className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
                    {g.cta ? t(g.cta) : t("Join now")}
                  </span>
                </a>
              ))}
            </div>
          ) : null}

          <Button variant="ghost" className="w-full" onClick={() => setOpen(false)}>
            {v("site_popup_dismiss") ? t(v("site_popup_dismiss")) : t("Continue shopping")}
          </Button>
        </div>
      </div>
    </div>
  );
}
