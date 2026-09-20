import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TRANSLATIONS, type LocaleCode } from "@/lib/i18n-dictionaries";
import { translateTexts } from "@/lib/translate.functions";

export type { LocaleCode };

export type LocaleOption = {
  code: LocaleCode;
  /** Name shown in the switcher, written in the language itself. */
  label: string;
  /** Country/region hint. */
  region: string;
  /** ISO country code used to pick the flag icon. */
  flag: string;
  dir: "ltr" | "rtl";
  /** Browser language prefixes that map to this locale. */
  match: string[];
};

export const LOCALES: LocaleOption[] = [
  { code: "en", label: "English", region: "International", flag: "US", dir: "ltr", match: ["en"] },
  { code: "pt-BR", label: "Português", region: "Brasil", flag: "BR", dir: "ltr", match: ["pt"] },
  { code: "es", label: "Español", region: "España / LatAm", flag: "ES", dir: "ltr", match: ["es"] },
  { code: "hi", label: "हिन्दी", region: "India", flag: "IN", dir: "ltr", match: ["hi"] },
  { code: "ur", label: "اردو", region: "Pakistan", flag: "PK", dir: "rtl", match: ["ur"] },
  { code: "bn", label: "বাংলা", region: "Bangladesh", flag: "BD", dir: "ltr", match: ["bn"] },
  { code: "en-NG", label: "English", region: "Nigeria", flag: "NG", dir: "ltr", match: ["ha", "yo", "ig"] },
  { code: "ar", label: "العربية", region: "السعودية", flag: "SA", dir: "rtl", match: ["ar"] },
];

const STORAGE_KEY = "pref_locale";
const CACHE_PREFIX = "i18n_cache_";

/** Translations already fetched in an earlier visit — instant on next load. */
function loadCache(code: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + code);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveCache(code: string, map: Record<string, string>) {
  try {
    localStorage.setItem(CACHE_PREFIX + code, JSON.stringify(map));
  } catch {
    /* storage full / unavailable */
  }
}

export function localeOption(code: string): LocaleOption {
  return LOCALES.find((l) => l.code === code) ?? LOCALES[0]!;
}

function detectLocale(): LocaleCode {
  if (typeof navigator === "undefined") return "en";
  const langs = [navigator.language, ...(navigator.languages ?? [])].filter(Boolean) as string[];
  for (const raw of langs) {
    const lower = raw.toLowerCase();
    const exact = LOCALES.find((l) => l.code.toLowerCase() === lower);
    if (exact) return exact.code;
    const base = lower.split("-")[0]!;
    const hit = LOCALES.find((l) => l.match.includes(base));
    if (hit) return hit.code;
  }
  return "en";
}

export function translate(locale: LocaleCode, text: string): string {
  if (locale === "en" || locale === "en-NG") return text;
  const entry = TRANSLATIONS[text];
  return (entry && entry[locale]) || text;
}

type I18nValue = {
  locale: LocaleCode;
  option: LocaleOption;
  setLocale: (code: LocaleCode) => void;
  t: (text: string, vars?: Record<string, string | number>) => string;
  /** True while new text is being translated in the background. */
  translating: boolean;
};

const Ctx = createContext<I18nValue | null>(null);

/** Languages the automatic (AI) translation layer covers. */
const AUTO_LOCALES: LocaleCode[] = ["pt-BR", "es", "hi", "ur", "bn", "ar"];

/** Text that should never be sent for translation (URLs, codes, numbers…). */
function translatable(text: string): boolean {
  const s = text.trim();
  if (s.length < 2 || s.length > 3000) return false;
  if (/^https?:\/\//i.test(s) || s.startsWith("/") || s.startsWith("#")) return false;
  if (/^[\d\s.,:%$€£+\-#/*()]+$/.test(s)) return false;
  return /\p{L}{2,}/u.test(s);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>("en");
  /* AI-translated strings for content that is not in the static dictionary */
  const [dynamic, setDynamic] = useState<Record<string, Record<string, string>>>({});
  const pending = useRef<Set<string>>(new Set());
  const asked = useRef<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [translating, setTranslating] = useState(false);

  const flush = useCallback((code: LocaleCode) => {
    const texts = Array.from(pending.current).slice(0, 60);
    pending.current = new Set(Array.from(pending.current).slice(60));
    if (!texts.length) {
      setTranslating(false);
      return;
    }
    setTranslating(true);
    void translateTexts({ data: { locale: code, texts } })
      .then((res) => {
        const map = res?.map ?? {};
        if (!Object.keys(map).length) return;
        setDynamic((prev) => {
          const merged = { ...(prev[code] ?? {}), ...map };
          saveCache(code, merged);
          return { ...prev, [code]: merged };
        });
      })
      .catch(() => {
        /* translation unavailable — English stays visible */
      })
      .finally(() => {
        if (pending.current.size) {
          timer.current = setTimeout(() => flush(code), 50);
        } else {
          setTranslating(false);
        }
      });
  }, []);

  const queue = useCallback(
    (code: LocaleCode, text: string) => {
      const key = `${code}::${text}`;
      if (asked.current.has(key)) return;
      asked.current.add(key);
      pending.current.add(text);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => flush(code), 120);
    },
    [flush],
  );

  /* restore saved choice (or detect the visitor's language) after hydration */
  useEffect(() => {
    let next: LocaleCode | null = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && LOCALES.some((l) => l.code === saved)) next = saved as LocaleCode;
    } catch {
      /* ignore */
    }
    setLocaleState(next ?? detectLocale());
  }, []);

  /* reuse translations cached in this browser so pages render translated at once */
  useEffect(() => {
    if (!AUTO_LOCALES.includes(locale)) return;
    const cached = loadCache(locale);
    if (Object.keys(cached).length) {
      setDynamic((prev) => ({ ...prev, [locale]: { ...cached, ...(prev[locale] ?? {}) } }));
    }
  }, [locale]);

  /* keep <html lang/dir> in sync so RTL languages render correctly */
  useEffect(() => {
    const opt = localeOption(locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = opt.dir;
  }, [locale]);

  const setLocale = useCallback((code: LocaleCode) => {
    setLocaleState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* ignore */
    }
  }, []);

  const t = useCallback(
    (text: string, vars?: Record<string, string | number>) => {
      let out = translate(locale, text);
      /* Not in the dictionary? Use (or request) an automatic translation. */
      if (out === text && AUTO_LOCALES.includes(locale) && translatable(text)) {
        const cached = dynamic[locale]?.[text.trim()];
        if (cached) out = cached;
        else if (typeof window !== "undefined") queue(locale, text.trim());
      }
      if (vars) {
        for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
      }
      return out;
    },
    [locale, dynamic, queue],
  );

  const value = useMemo<I18nValue>(
    () => ({ locale, option: localeOption(locale), setLocale, t, translating }),
    [locale, setLocale, t, translating],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nValue {
  return (
    useContext(Ctx) ?? {
      locale: "en",
      option: LOCALES[0]!,
      setLocale: () => {},
      t: (text: string) => text,
      translating: false,
    }
  );
}

/** Convenience hook: `const t = useT(); t("Home")` */
export function useT() {
  return useI18n().t;
}
