"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isLanguage, type Language } from "@/lib/i18n";

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => Promise<void> };
const LanguageContext = createContext<LanguageContextValue | null>(null);

export default function LanguageProvider({ initialLanguage, children }: { initialLanguage: Language; children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const saved = window.localStorage.getItem("mtarena_language");
    if (isLanguage(saved) && saved !== initialLanguage) {
      setLanguageState(saved);
      document.cookie = `mtarena_language=${saved}; Path=/; Max-Age=31536000; SameSite=Lax`;
      document.documentElement.lang = saved;
      document.documentElement.dir = saved === "ar" ? "rtl" : "ltr";
    }
  }, [initialLanguage]);

  const setLanguage = useCallback(async (next: Language) => {
    setLanguageState(next);
    window.localStorage.setItem("mtarena_language", next);
    document.cookie = `mtarena_language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    try {
      await fetch("/api/account/language", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: next }),
      });
    } finally {
      router.refresh();
    }
  }, [router, pathname]);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}
