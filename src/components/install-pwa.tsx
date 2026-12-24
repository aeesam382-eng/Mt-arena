"use client";

import { useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
};

type InstallLanguage = "en" | "ar" | "hi" | "pt" | "de";

type InstallStatus =
  | "idle"
  | "installing"
  | "accepted"
  | "installed"
  | "dismissed"
  | "failed";

const messages = {
  en: {
    install: "＋ INSTALL WEB APP",
    unavailable: "WEB INSTALL · NOT AVAILABLE",
    installed: "WEB APP INSTALLED",
    installing: "Installing...",
    accepted: "Installation request accepted.",
    dismissed: "Installation was dismissed.",
    failed: "Installation could not be completed. Please try again.",
    ios: "Install MT ARENA on your device",
    iosSteps: "Tap the Share button in Safari, then select Add to Home Screen and confirm.",
    iosClose: "Close instructions",
    iosOpen: "Show installation instructions",
  },
  ar: {
    install: "＋ تثبيت نسخة الويب",
    unavailable: "التثبيت غير متاح حالياً",
    installed: "تم تثبيت نسخة الويب",
    installing: "جارٍ التثبيت...",
    accepted: "تم قبول طلب التثبيت.",
    dismissed: "تم رفض طلب التثبيت.",
    failed: "تعذر إكمال التثبيت. حاول مرة أخرى.",
    ios: "ثبّت MT ARENA على جهازك",
    iosSteps: "اضغط زر المشاركة في Safari، ثم اختر إضافة إلى الشاشة الرئيسية وأكد العملية.",
    iosClose: "إغلاق التعليمات",
    iosOpen: "عرض تعليمات التثبيت",
  },
  hi: {
    install: "＋ वेब ऐप इंस्टॉल करें",
    unavailable: "इंस्टॉलेशन अभी उपलब्ध नहीं है",
    installed: "वेब ऐप इंस्टॉल हो गया",
    installing: "इंस्टॉल हो रहा है...",
    accepted: "इंस्टॉलेशन अनुरोध स्वीकार किया गया।",
    dismissed: "इंस्टॉलेशन अनुरोध अस्वीकार किया गया।",
    failed: "इंस्टॉलेशन पूरा नहीं हो सका। कृपया पुनः प्रयास करें।",
    ios: "अपने डिवाइस पर MT ARENA इंस्टॉल करें",
    iosSteps: "Safari में Share बटन दबाएं, फिर Add to Home Screen चुनें और पुष्टि करें।",
    iosClose: "निर्देश बंद करें",
    iosOpen: "इंस्टॉलेशन निर्देश दिखाएं",
  },
  pt: {
    install: "＋ INSTALAR APLICATIVO WEB",
    unavailable: "INSTALAÇÃO NÃO DISPONÍVEL",
    installed: "APLICATIVO WEB INSTALADO",
    installing: "Instalando...",
    accepted: "Solicitação de instalação aceita.",
    dismissed: "Solicitação de instalação recusada.",
    failed: "Não foi possível concluir a instalação. Tente novamente.",
    ios: "Instale o MT ARENA no seu dispositivo",
    iosSteps: "Toque no botão Compartilhar no Safari, selecione Adicionar à Tela de Início e confirme.",
    iosClose: "Fechar instruções",
    iosOpen: "Mostrar instruções de instalação",
  },
  de: {
    install: "＋ WEB-APP INSTALLIEREN",
    unavailable: "INSTALLATION NICHT VERFÜGBAR",
    installed: "WEB-APP INSTALLIERT",
    installing: "Installation läuft...",
    accepted: "Installationsanfrage angenommen.",
    dismissed: "Installationsanfrage abgelehnt.",
    failed: "Die Installation konnte nicht abgeschlossen werden. Bitte erneut versuchen.",
    ios: "MT ARENA auf deinem Gerät installieren",
    iosSteps: "Tippe in Safari auf Teilen, wähle Zum Home-Bildschirm und bestätige.",
    iosClose: "Anleitung schließen",
    iosOpen: "Installationsanleitung anzeigen",
  },
} as const;

const DISMISS_KEY = "mt-arena-install-dismissed";

export default function InstallPwa({
  lang = "en",
}: {
  lang?: InstallLanguage;
}) {
  const t = messages[lang];
  const rtl = lang === "ar";

  const [prompt, setPrompt] =
    useState<InstallPromptEvent | null>(null);

  const [status, setStatus] = useState<InstallStatus>("idle");
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSHelp, setShowIOSHelp] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isStandalone = () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean(
        (navigator as Navigator & { standalone?: boolean }).standalone
      );

    const isAppleMobile = () =>
      /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" &&
        navigator.maxTouchPoints > 1);

    if (isStandalone()) {
      setStatus("installed");
      return;
    }

    const ios = isAppleMobile();
    setIsIOS(ios);

    try {
      if (localStorage.getItem(DISMISS_KEY) === "true") {
        setDismissed(true);
        setStatus("dismissed");
      }
    } catch {
      // Storage is optional.
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };

    const onInstalled = () => {
      setStatus("installed");
      setPrompt(null);
      setDismissed(false);

      try {
        localStorage.removeItem(DISMISS_KEY);
      } catch {
        // Storage is optional.
      }
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (status === "installing" || status === "installed") return;

    if (isIOS) {
      setShowIOSHelp((previous) => !previous);
      return;
    }

    if (!prompt || dismissed) return;

    setStatus("installing");

    try {
      await prompt.prompt();

      const choice = await prompt.userChoice;

      setPrompt(null);

      if (choice.outcome === "accepted") {
        setStatus("accepted");
      } else {
        setStatus("dismissed");
        setDismissed(true);

        try {
          localStorage.setItem(DISMISS_KEY, "true");
        } catch {
          // Storage is optional.
        }
      }
    } catch {
      setStatus("failed");
      setPrompt(null);
    }
  }

  const buttonText =
    status === "installed"
      ? t.installed
      : status === "installing"
        ? t.installing
        : status === "accepted"
          ? t.accepted
          : status === "dismissed"
            ? t.dismissed
            : status === "failed"
              ? t.failed
              : isIOS
                ? t.iosOpen
                : prompt && !dismissed
                  ? t.install
                  : t.unavailable;

  return (
    <div
      className="pwa-install"
      lang={lang}
      dir={rtl ? "rtl" : "ltr"}
    >
      <button
        type="button"
        className="pwa-button"
        onClick={install}
        disabled={
          status === "installing" ||
          status === "installed" ||
          (!isIOS && (!prompt || dismissed))
        }
        aria-label={buttonText}
        title={buttonText}
        aria-busy={status === "installing"}
        style={{ minHeight: 44 }}
      >
        {buttonText}
      </button>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {status === "failed" && t.failed}
        {status === "accepted" && t.accepted}
      </div>

      {isIOS && showIOSHelp && status !== "installed" && (
        <div
          className="pwa-install-help"
          role="region"
          aria-label={t.ios}
        >
          <p>{t.ios}</p>
          <p>{t.iosSteps}</p>

          <button
            type="button"
            className="pwa-button"
            style={{ minHeight: 44 }}
            onClick={() => setShowIOSHelp(false)}
          >
            {t.iosClose}
          </button>
        </div>
      )}
    </div>
  );
}