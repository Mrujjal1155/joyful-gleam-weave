import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useSiteContent } from "@/lib/use-site-content";

/**
 * Product / catalogue image with a brand-logo fallback.
 *
 * Order of preference:
 *  1. the real product image
 *  2. the website logo configured in Admin → Website
 *  3. the brand name as text (never a generic placeholder image)
 */
export function ProductImage({
  src,
  alt,
  className,
  imgClassName,
  eager,
}: {
  src?: string | null | undefined;
  alt: string;
  className?: string | undefined;
  imgClassName?: string | undefined;
  eager?: boolean | undefined;
}) {
  const { v } = useSiteContent();
  const logo = v("site_brand_logo")?.trim();
  const brand = (v("site_brand_name") || "").trim();
  const [failed, setFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const real = (src ?? "").trim();
  const showReal = real && !failed;
  const showLogo = !showReal && logo && !logoFailed;

  return (
    <span className={cn("flex items-center justify-center overflow-hidden bg-secondary/60", className)}>
      {showReal ? (
        <img
          src={real}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className={cn("h-full w-full object-cover", imgClassName)}
        />
      ) : showLogo ? (
        <img
          src={logo}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setLogoFailed(true)}
          className="max-h-[62%] max-w-[72%] object-contain opacity-80"
        />
      ) : (
        <span className="px-2 text-center text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
          {brand}
        </span>
      )}
    </span>
  );
}
