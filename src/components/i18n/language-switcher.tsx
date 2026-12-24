"use client";

import { useLanguage } from "./language-provider";
import { LANGUAGES, LANGUAGE_LABELS, type Language } from "@/lib/i18n";

const ariaLabels: Record<Language, string> = {
  en: "Choose platform language",
  ar: "اختر لغة المنصة",
  hi: "प्लेटफ़ॉर्म की भाषा चुनें",
  pt: "Escolher o idioma da plataforma",
  de: "Plattformsprache auswählen",
};

export default function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();
  return (
    <label className="mt-language-switcher" aria-label={ariaLabels[language]}>
      <span aria-hidden="true">◎</span>
      <select value={language} onChange={(event) => void setLanguage(event.target.value as Language)}>
        {LANGUAGES.map((code) => <option value={code} key={code}>{LANGUAGE_LABELS[code]}</option>)}
      </select>
    </label>
  );
}
