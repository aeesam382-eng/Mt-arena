"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { isLanguage, type Language } from "@/lib/i18n";

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => Promise<void> };
const LanguageContext = createContext<LanguageContextValue | null>(null);

export default function LanguageProvider({ initialLanguage, accountLanguageIsAuthoritative, children }: { initialLanguage: Language; accountLanguageIsAuthoritative: boolean; children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => isLanguage(initialLanguage) ? initialLanguage : "en");
  const router = useRouter();

  useEffect(() => {
    const saved = window.localStorage.getItem("mtarena_language");
    const validInitial = isLanguage(initialLanguage) ? initialLanguage : "en";
    const selected = accountLanguageIsAuthoritative ? validInitial : isLanguage(saved) ? saved : validInitial;
    setLanguageState(selected);
    window.localStorage.setItem("mtarena_language", selected);
    document.cookie = `mtarena_language=${selected}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = selected;
    document.documentElement.dir = selected === "ar" ? "rtl" : "ltr";
  }, [initialLanguage, accountLanguageIsAuthoritative]);

  const setLanguage = useCallback(async (next: Language) => {
    const selected = isLanguage(next) ? next : "en";
    const previous = language;

    setLanguageState(selected);
    window.localStorage.setItem("mtarena_language", selected);
    document.cookie = `mtarena_language=${selected}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = selected;
    document.documentElement.dir = selected === "ar" ? "rtl" : "ltr";

    if (!accountLanguageIsAuthoritative) return;

    try {
      const response = await fetch("/api/account/language", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: selected }),
      });
      if (!response.ok) throw new Error("LANGUAGE_SAVE_FAILED");
      router.refresh();
    } catch (error) {
      setLanguageState(previous);
      window.localStorage.setItem("mtarena_language", previous);
      document.cookie = `mtarena_language=${previous}; Path=/; Max-Age=31536000; SameSite=Lax`;
      document.documentElement.lang = previous;
      document.documentElement.dir = previous === "ar" ? "rtl" : "ltr";
      throw error;
    }
  }, [accountLanguageIsAuthoritative, language, router]);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}
