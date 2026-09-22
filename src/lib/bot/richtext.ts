const CE_TOKEN = /\{\s*ce\s*:\s*(\d{5,25})\s*(?::\s*([^}]*?))?\s*\}/gi;

export function plainRich(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(CE_TOKEN, (_m, _id: string, glyph?: string) => (glyph ?? "").trim())
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
