"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { isLanguage, type Language } from "@/lib/i18n";

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => Promise<void>;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export default function LanguageProvider({
  initialLanguage,
  accountLanguageIsAuthoritative,
  children,
}: {
  initialLanguage: Language;
  accountLanguageIsAuthoritative: boolean;
  children: ReactNode;
}) {
  const [language, setLanguageState] = useState<Language>(() =>
    isLanguage(initialLanguage) ? initialLanguage : "en",
  );
  const router = useRouter();

  const requestSequence = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    requestSequence.current += 1;
    activeRequest.current?.abort();
    activeRequest.current = null;

    const saved = window.localStorage.getItem("mtarena_language");
    const validInitial = isLanguage(initialLanguage)
      ? initialLanguage
      : "en";

    const selected = accountLanguageIsAuthoritative
      ? validInitial
      : isLanguage(saved)
        ? saved
        : validInitial;

    setLanguageState(selected);
    window.localStorage.setItem("mtarena_language", selected);
    document.documentElement.lang = selected;
    document.documentElement.dir = selected === "ar" ? "rtl" : "ltr";
  }, [initialLanguage, accountLanguageIsAuthoritative]);

  const setLanguage = useCallback(
    async (next: Language) => {
      const selected = isLanguage(next) ? next : "en";

      if (selected === language) return;

      const sequence = ++requestSequence.current;

      activeRequest.current?.abort();

      const controller = new AbortController();
      activeRequest.current = controller;

      try {
        const response = await fetch("/api/account/language", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ language: selected }),
          signal: controller.signal,
        });

        if (!response.ok || sequence !== requestSequence.current) {
          return;
        }

        setLanguageState(selected);
        window.localStorage.setItem("mtarena_language", selected);
        document.documentElement.lang = selected;
        document.documentElement.dir =
          selected === "ar" ? "rtl" : "ltr";

        router.refresh();
      } catch {
        // Keep the previous language when the request fails or is aborted.
      } finally {
        if (sequence === requestSequence.current) {
          activeRequest.current = null;
        }
      }
    },
    [language, router],
  );

  const value = useMemo(
    () => ({ language, setLanguage }),
    [language, setLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }

  return context;
}
