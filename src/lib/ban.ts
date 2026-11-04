/** Normalised identifiers used to match banned customers. */
export function banKeys(email?: string | null, phone?: string | null) {
  const keys: { kind: "email" | "phone"; value: string }[] = [];
  const e = (email ?? "").trim().toLowerCase();
  if (e) keys.push({ kind: "email", value: e });
  const digits = (phone ?? "").replace(/\D/g, "");
  // Compare on the last 10 digits so 01…, 8801…, +8801… all match.
  if (digits.length >= 6) keys.push({ kind: "phone", value: digits.slice(-10) });
  return keys;
}
