import Papa from "papaparse";
import { z } from "zod";

export const stockFormats = ["auto", "lines", "email-password", "pipe", "csv", "blocks", "json"] as const;
export type StockFormat = typeof stockFormats[number];
export type StockEntry = { content: string; identity: string; format: string };
export const stockUploadInput = z.object({ product_id: z.string().uuid(), format: z.enum(stockFormats), text: z.string().trim().min(1).max(2_000_000) });

function normalize(value: string) { return value.normalize("NFC").replace(/\r\n?/g, "\n").trim(); }
function entry(content: string, format: string, email?: string): StockEntry {
  const normalized = normalize(content);
  if (!normalized || normalized.length > 20000) throw new Error("Each item must contain 1–20,000 characters.");
  // The same account is never reusable, even with a changed password or format.
  const detectedEmail = email ?? normalized.match(/(?:^|\n)(?:email\s*:\s*)?([^\s:|,]+@[^\s:|,]+)(?=[:|,\s]|$)/i)?.[1];
  return { content: normalized, format, identity: detectedEmail ? `email:${normalize(detectedEmail).toLowerCase()}` : `item:${normalized}` };
}
function credentials(fields: string[], format: string) {
  const [email, password, ...notes] = fields.map(normalize);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) throw new Error("Each account needs a valid email and password.");
  return entry(`Email: ${email}\nPassword: ${password}${notes.length ? `\nNote: ${notes.join(" | ")}` : ""}`, format, email);
}

export function parseStock(text: string, selected: StockFormat): StockEntry[] {
  const raw = normalize(text).replace(/^\uFEFF/, "");
  if (!raw) return [];
  let format = selected;
  if (format === "auto") {
    if (raw.startsWith("[")) format = "json";
    else if (/^\s*---\s*$/m.test(raw)) format = "blocks";
    else if (raw.split("\n").every((line) => !line.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+\s*\|/.test(line.trim()))) format = "pipe";
    else if (raw.split("\n").every((line) => !line.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+\s*:/.test(line.trim()))) format = "email-password";
    else if (raw.includes(",")) format = "csv";
    else format = "lines";
  }
  let items: StockEntry[];
  if (format === "json") {
    let values: unknown;
    try { values = JSON.parse(raw); } catch { throw new Error("Invalid JSON array."); }
    if (!Array.isArray(values)) throw new Error("Stock JSON must be an array.");
    items = values.map((value: unknown) => {
      if (typeof value === "string") return entry(value, format);
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("JSON items must be strings or objects.");
      const fields = Object.entries(value);
      if (!fields.length || fields.some(([, v]) => typeof v !== "string" && typeof v !== "number")) throw new Error("JSON fields must be text or numbers.");
      const email = fields.find(([key]) => key.toLowerCase() === "email")?.[1];
      return entry(fields.map(([key, v]) => `${key}: ${String(v)}`).join("\n"), format, typeof email === "string" ? email : undefined);
    });
  } else if (format === "blocks") {
    items = raw.split(/^\s*---\s*$/m).filter((block) => block.trim()).map((block) => entry(block, format));
  } else if (format === "csv") {
    const parsed = Papa.parse<string[]>(raw, { skipEmptyLines: "greedy" });
    if (parsed.errors.length) throw new Error("Invalid CSV. Check quotation marks and columns.");
    const rows = parsed.data;
    const header = rows[0]?.map((field) => field.trim().toLowerCase());
    const hasHeader = header?.includes("email") && header.includes("password");
    items = (hasHeader ? rows.slice(1) : rows).map((fields) => {
      if (hasHeader && header) {
        const email = fields[header.indexOf("email")] ?? "";
        const password = fields[header.indexOf("password")] ?? "";
        return credentials([email, password, ...fields.filter((_, i) => i !== header.indexOf("email") && i !== header.indexOf("password"))], format);
      }
      return fields.length === 1 ? entry(fields[0] ?? "", format) : credentials(fields, format);
    });
  } else {
    items = raw.split("\n").filter((line) => line.trim()).map((line) => {
      if (format === "pipe") return credentials(line.split("|"), format);
      if (format === "email-password") {
        const at = line.indexOf(":");
        if (at < 1) throw new Error("Each account needs email:password.");
        return credentials([line.slice(0, at), line.slice(at + 1)], format);
      }
      return entry(line, format);
    });
  }
  if (items.length > 1000) throw new Error("Upload at most 1,000 items per batch.");
  return items;
}

export function stockPreview(text: string, format: StockFormat) {
  try {
    const items = parseStock(text, format);
    const unique = new Set(items.map((item) => item.identity)).size;
    return { items, duplicates: items.length - unique, error: "" };
  } catch (error) { return { items: [] as StockEntry[], duplicates: 0, error: error instanceof Error ? error.message : "Invalid stock format." }; }
}