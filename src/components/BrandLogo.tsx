import { useEffect, useState } from "react";

const LOGO_CACHE_KEY = "qorix_brand_logo_url";

/**
 * Renders the current site logo. The last known logo URL is cached in
 * localStorage so the real logo appears instantly on the next visit.
 * When no logo is configured we render the brand name as text — never a
 * placeholder image or an empty box.
 */
export function BrandLogo({
  src,
  name,
  className,
  textClassName,
}: {
  src?: string | null | undefined;
  name?: string | null | undefined;
  className?: string | undefined;
  textClassName?: string | undefined;
}) {
  const [cached, setCached] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (src) {
      try {
        localStorage.setItem(LOGO_CACHE_KEY, src);
      } catch {
        /* ignore */
      }
      setCached(null);
      setFailed(false);
      return;
    }
    try {
      const stored = localStorage.getItem(LOGO_CACHE_KEY);
      if (stored) setCached(stored);
    } catch {
      /* ignore */
    }
  }, [src]);

  const label = (name ?? "").trim();
  const effective = src?.trim() || cached || "";

  if (!effective || failed) {
    return (
      <span className={textClassName ?? "text-xl font-extrabold tracking-tight"}>{label}</span>
    );
  }

  return (
    <img
      src={effective}
      alt={label ? `${label} logo` : "Logo"}
      decoding="async"
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
