"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./language-provider";
import type { Language } from "@/lib/i18n";

const languageOrder: Language[] = ["en", "de", "pt", "hi", "ar"];
const languageNames: Record<Language, string> = {
  en: "English",
  de: "Deutsch",
  pt: "Português",
  hi: "हिन्दी",
  ar: "عربي",
};

const ariaLabels: Record<Language, string> = {
  en: "Choose platform language",
  ar: "اختر لغة المنصة",
  hi: "प्लेटफ़ॉर्म की भाषा चुनें",
  pt: "Escolher o idioma da plataforma",
  de: "Plattformsprache auswählen",
};

export default function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      rootRef.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]')?.focus();
    }
  }, [open]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
    );
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = currentIndex;

    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + items.length) % items.length;
    else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + items.length) % items.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = items.length - 1;
    else return;

    event.preventDefault();
    items[nextIndex]?.focus();
  };

  return (
    <div className="mt-language-switcher" ref={rootRef}>
      <button
        ref={triggerRef}
        className="mt-language-trigger"
        type="button"
        aria-label={ariaLabels[language]}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="mt-language-menu"
        onClick={() => setOpen((current) => !current)}
      >
        <svg
          className="mt-language-globe"
          viewBox="0 0 40 40"
          role="img"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <radialGradient id="mt-globe-metal" cx="32%" cy="24%" r="78%">
              <stop offset="0%" stopColor="#fff0b0" />
              <stop offset="34%" stopColor="#d4af37" />
              <stop offset="72%" stopColor="#8a6d1f" />
              <stop offset="100%" stopColor="#30230a" />
            </radialGradient>
            <clipPath id="mt-globe-clip">
              <circle cx="20" cy="20" r="15.5" />
            </clipPath>
          </defs>
          <circle cx="20" cy="20" r="18" fill="#090a0d" stroke="#8a6d1f" strokeWidth="1.2" />
          <circle cx="20" cy="20" r="15.5" fill="url(#mt-globe-metal)" />
          <g clipPath="url(#mt-globe-clip)" fill="none" stroke="#ffe58a" strokeWidth="1.05" opacity=".92">
            <ellipse cx="20" cy="20" rx="6.4" ry="15.5" />
            <ellipse cx="20" cy="20" rx="12" ry="15.5" />
            <path d="M4.5 20h31M7 13.2h26M7 26.8h26" />
            <path d="M9.5 8.5c5.8 3.1 15.2 3.1 21 0M9.5 31.5c5.8-3.1 15.2-3.1 21 0" opacity=".65" />
          </g>
          <circle cx="20" cy="20" r="15.5" fill="none" stroke="#f8df83" strokeWidth=".8" />
          <path d="M10 8.5c3-2.6 6.4-3.9 10-3.9" fill="none" stroke="#fff4c4" strokeWidth="1.4" strokeLinecap="round" opacity=".8" />
        </svg>
        <span className="mt-language-caret" aria-hidden="true">⌄</span>
      </button>

      {open && (
        <div
          id="mt-language-menu"
          className="mt-language-menu"
          role="menu"
          aria-label={ariaLabels[language]}
          onKeyDown={handleMenuKeyDown}
        >
          {languageOrder.map((code) => {
            const active = language === code;
            return (
              <button
                key={code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`mt-language-option${active ? " is-active" : ""}`}
                onClick={() => {
                  void setLanguage(code);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <span>{languageNames[code]}</span>
                <span className="mt-language-check" aria-hidden="true">{active ? "✓" : ""}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
