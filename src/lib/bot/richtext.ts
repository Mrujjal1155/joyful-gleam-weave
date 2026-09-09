const CE_TOKEN = /\{\s*ce\s*:\s*(\d{5,25})\s*(?::\s*([^}]*?))?\s*\}/gi;
const DEFAULT_GLYPH = "🔹";

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function renderRich(value: string | null | undefined): string {
  const text = String(value ?? "");
  if (!text.trim()) return "";
  return escapeHtml(text)
    .replace(CE_TOKEN, (_m, id: string, glyph?: string) => {
      const fallback = (glyph ?? "").trim() || DEFAULT_GLYPH;
      return `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>`;
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function plainRich(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(CE_TOKEN, (_m, _id: string, glyph?: string) => (glyph ?? "").trim())
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function hasCustomEmojiToken(value: string | null | undefined) {
  CE_TOKEN.lastIndex = 0;
  return CE_TOKEN.test(String(value ?? ""));
}
