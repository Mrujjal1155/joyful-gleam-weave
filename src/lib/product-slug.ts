/** Descriptive, stable URL slugs for product pages. Pure: shared by server and client. */
export function slugify(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return s || "product";
}

/** Assigns unique slugs; duplicates get -2, -3… in stable id order. */
export function buildSlugMap(products: { id: string; name: string }[]): Map<string, string> {
  const byId = new Map<string, string>();
  const used = new Set<string>();
  const sorted = [...products].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const p of sorted) {
    const base = slugify(p.name);
    let slug = base;
    let n = 2;
    while (used.has(slug)) slug = `${base}-${n++}`;
    used.add(slug);
    byId.set(p.id, slug);
  }
  return byId;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
