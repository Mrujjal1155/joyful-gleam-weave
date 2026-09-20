import { Clock, LifeBuoy, Wrench } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useSiteContent } from "@/lib/use-site-content";
import defaultBanner from "@/assets/maintenance-banner.jpg";

/* Full-screen storefront maintenance notice — shown while site_maintenance is on. */
export function MaintenanceScreen() {
  const { v } = useSiteContent();
  const banner = v("site_maintenance_image") || defaultBanner;
  const whatsapp = v("site_whatsapp");
  const email = v("site_contact_email");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-border/70 bg-card shadow-2xl">
        <div className="relative">
          <img
            src={banner}
            alt=""
            width={1536}
            height={768}
            className="h-44 w-full object-cover sm:h-60"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/40 to-transparent" />
          <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl border border-primary/40 bg-background/70 text-primary backdrop-blur">
            <Wrench className="size-7" />
          </span>
        </div>

        <div className="space-y-5 px-6 pb-8 pt-6 text-center sm:px-10">
          <BrandLogo
            src={v("site_brand_logo")}
            name={v("site_brand_name")}
            className="mx-auto h-11 w-auto object-contain"
            textClassName="text-xl"
          />

          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              <span className="size-1.5 animate-pulse rounded-full bg-primary" /> Maintenance mode
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {v("site_maintenance_title")}
            </h1>
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {v("site_maintenance_message")}
            </p>
          </div>

          {v("site_maintenance_eta") && (
            <p className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-secondary/40 px-4 py-2 text-sm text-muted-foreground">
              <Clock className="size-4 shrink-0" /> {v("site_maintenance_eta")}
            </p>
          )}

          {(whatsapp || email) && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {whatsapp && (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                >
                  <LifeBuoy className="size-4" /> Chat with support
                </a>
              )}
              {email && (
                <a
                  href={`mailto:${email}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium transition hover:bg-secondary/60"
                >
                  {email}
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        {v("site_copyright").replace("{year}", String(new Date().getFullYear()))}
      </p>
    </div>
  );
}
