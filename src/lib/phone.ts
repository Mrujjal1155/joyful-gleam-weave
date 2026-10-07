/** Shared helpers for the customer's WhatsApp number (browser + server safe). */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Convert Bangla digits to ASCII and drop spaces/dashes/brackets, keeping a leading "+". */
export function normalizePhone(raw: string): string {
  const ascii = raw.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  const trimmed = ascii.trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  return plus + trimmed.replace(/\D/g, "");
}

/** A WhatsApp number needs 8–15 digits (E.164 range). */
export function isValidPhone(raw: string): boolean {
  const digits = normalizePhone(raw).replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

/** wa.me link; local Bangladeshi numbers (01XXXXXXXXX) get the 880 country code. */
export function whatsappLink(raw: string): string | null {
  let digits = normalizePhone(raw).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 11 && digits.startsWith("01")) digits = `88${digits}`;
  else if (digits.startsWith("00")) digits = digits.slice(2);
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

/** Older orders kept the number inside notes ("WhatsApp: 017…"). */
export function phoneFromNotes(notes: string | null | undefined): string | null {
  const m = /WhatsApp:\s*([+\d০-৯][\d০-৯\s\-()]{5,})/i.exec(notes ?? "");
  return m?.[1] ? normalizePhone(m[1]) : null;
}
