/**
 * Automatic translation for text that is not in the built-in dictionary
 * (admin-written site content, product names, descriptions, blog posts…).
 *
 * Every translated string is cached in `translation_cache`, so each sentence is
 * only ever sent to the AI once per language. If the AI is unavailable the
 * original English text is returned — the page never breaks.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const LANGUAGE_NAMES: Record<string, string> = {
  "pt-BR": "Brazilian Portuguese",
  es: "Spanish",
  hi: "Hindi",
  ur: "Urdu",
  bn: "Bengali (Bangla)",
  ar: "Arabic",
};

const input = z.object({
  locale: z.string().min(2).max(10),
  texts: z.array(z.string().min(1).max(4000)).min(1).max(60),
});

/** Stable short key for a source string. */
function hashOf(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 + c + 1, 2246822519) >>> 0;
  }
  return `${h1.toString(36)}${h2.toString(36)}`;
}

async function aiTranslate(language: string, texts: string[]): Promise<string[] | null> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) return null;

  const prompt = [
    `Translate every item of the following JSON array from English into ${language}.`,
    "Rules: keep the exact same number of items and the same order; keep placeholders like {year} or {brand} untouched;",
    "keep brand names, product names, emails and URLs as they are; translate naturally for an e-commerce website;",
    "reply with json only — a JSON array of translated strings, nothing else.",
    "",
    JSON.stringify(texts),
  ].join("\n");

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        input: prompt,
        stream: true,
        reasoning: { effort: "low" },
        text: {
          format: {
            type: "json_schema",
            name: "translations",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["items"],
              properties: {
                items: { type: "array", items: { type: "string" } },
              },
            },
          },
        },
      }),
    });

    if (!res.ok || !res.body) {
      console.error("translate: gateway responded", res.status);
      return null;
    }

    // Read the SSE stream and collect the output text.
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let out = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const evt = JSON.parse(payload) as {
            type?: string;
            delta?: string;
            response?: { output_text?: string };
          };
          if (evt.type === "response.output_text.delta" && typeof evt.delta === "string") out += evt.delta;
          else if (evt.type === "response.completed" && evt.response?.output_text) out = evt.response.output_text;
        } catch {
          /* ignore partial event */
        }
      }
    }

    const parsed = JSON.parse(out) as { items?: unknown };
    const items = Array.isArray(parsed.items) ? parsed.items.map((i) => String(i)) : null;
    if (!items || items.length !== texts.length) return null;
    return items;
  } catch (err) {
    console.error("translate failed", err);
    return null;
  }
}

/**
 * Returns a `{ source: translated }` map. Cached strings come back instantly;
 * anything new is translated once and then stored for everyone.
 */
export const translateTexts = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => input.parse(raw))
  .handler(async ({ data }) => {
    const locale = data.locale;
    const language = LANGUAGE_NAMES[locale];
    const unique = Array.from(new Set(data.texts.map((t) => t.trim()).filter(Boolean)));
    if (!language || unique.length === 0) return { map: {} as Record<string, string> };

    // Cheap abuse guard: a normal visitor sends a handful of batches per page.
    const { allow, callerKey } = await import("@/lib/rate-limit.server");
    const withinLimit = allow(callerKey("translate"), 40, 60_000);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const hashes = new Map(unique.map((t) => [hashOf(t), t]));

    const map: Record<string, string> = {};
    const { data: rows } = await supabaseAdmin
      .from("translation_cache")
      .select("source_hash, translated")
      .eq("locale", locale)
      .in("source_hash", Array.from(hashes.keys()));

    for (const r of rows ?? []) {
      const src = hashes.get((r as { source_hash: string }).source_hash);
      if (src) map[src] = (r as { translated: string }).translated;
    }

    const missing = unique.filter((t) => !(t in map));
    // Over the limit: cached translations are still served, only new AI calls stop.
    if (missing.length === 0 || !withinLimit) return { map };

    // Public visitors may only consume existing cache entries. Requiring a
    // verified account for new metered AI work prevents anonymous cost abuse.
    const { optionalUserId } = await import("@/lib/optional-auth.server");
    if (!(await optionalUserId())) return { map };

    /* Small parallel chunks keep the first visible translation fast. */
    const CHUNK = 10;
    const chunks: string[][] = [];
    for (let i = 0; i < missing.length; i += CHUNK) chunks.push(missing.slice(i, i + CHUNK));

    const results = await Promise.all(chunks.map((c) => aiTranslate(language, c)));

    const inserts: { locale: string; source_hash: string; source: string; translated: string }[] = [];
    results.forEach((translated, ci) => {
      if (!translated) return;
      chunks[ci]!.forEach((source, i) => {
        const value = translated[i];
        if (!value) return;
        map[source] = value;
        inserts.push({ locale, source_hash: hashOf(source), source, translated: value });
      });
    });

    if (inserts.length) {
      await supabaseAdmin.from("translation_cache").upsert(inserts, { onConflict: "locale,source_hash" });
    }

    return { map };
  });
