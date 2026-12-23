"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { isLanguage, type Language } from "@/lib/i18n";

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => Promise<void> };
const LanguageContext = createContext<LanguageContextValue | null>(null);

export default function LanguageProvider({ initialLanguage, accountLanguageIsAuthoritative, children }: { initialLanguage: Language; accountLanguageIsAuthoritative: boolean; children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const router = useRouter();

  useEffect(() => {
    const saved = window.localStorage.getItem("mtarena_language");
    const selected = accountLanguageIsAuthoritative ? initialLanguage : isLanguage(saved) ? saved : initialLanguage;
    setLanguageState(selected);
    window.localStorage.setItem("mtarena_language", selected);
    document.cookie = `mtarena_language=${selected}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = selected;
    document.documentElement.dir = selected === "ar" ? "rtl" : "ltr";
  }, [initialLanguage, accountLanguageIsAuthoritative]);

  const setLanguage = useCallback(async (next: Language) => {
    setLanguageState(next);
    window.localStorage.setItem("mtarena_language", next);
    document.cookie = `mtarena_language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    const response = await fetch("/api/account/language", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: next }),
    });
    if (!response.ok) throw new Error("LANGUAGE_SAVE_FAILED");
    router.refresh();
  }, [router]);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}
