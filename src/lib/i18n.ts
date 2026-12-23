export const LANGUAGES = ["en", "ar", "hi", "pt", "de"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: "English",
  ar: "العربية",
  hi: "हिन्दी",
  pt: "Português",
  de: "Deutsch",
};

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

export const DIRECTION: Record<Language, "ltr" | "rtl"> = {
  en: "ltr", ar: "rtl", hi: "ltr", pt: "ltr", de: "ltr",
};
