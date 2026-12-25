"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useLanguage } from "@/components/i18n/language-provider";
import { uiCopy } from "@/lib/ui-copy";
import {
  postRegistration,
  REGISTRATION_REQUEST_ACCEPTED,
  registrationErrorMessage,
  RegistrationPayload,
} from "@/lib/registration-feedback";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        "expired-callback"?: () => void;
        "error-callback"?: () => void;
        retry?: "auto" | "never";
        "retry-interval"?: number;
        "refresh-expired"?: "auto" | "manual" | "never";
        "refresh-timeout"?: "auto" | "manual" | "never";
        theme?: "dark" | "light" | "auto";
      }) => string;
      remove: (widgetId: string) => void;
      reset: (widgetId: string) => void;
    };
  }
}

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

function requestFailureMessage(error: unknown, t: (key: Parameters<typeof uiCopy>[1]) => string): string {
  if (error instanceof DOMException && error.name === "AbortError") {
    return t("requestTimeout");
  }
  return t("requestFailed");
}

export default function RegisterForm() {
  const { language } = useLanguage();
  const t = useCallback((key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key), [language]);
  const slotRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!scriptReady || !siteKey || !slotRef.current || !window.turnstile || widgetRef.current) return;
    widgetRef.current = window.turnstile.render(slotRef.current, {
      sitekey: siteKey,
      theme: "dark",
      retry: "auto",
      "retry-interval": 8000,
      "refresh-expired": "auto",
      "refresh-timeout": "auto",
      callback: (token) => { setTurnstileToken(token); setMessage(""); setError(false); },
      "expired-callback": () => setTurnstileToken(""),
      "error-callback": () => {
        setTurnstileToken("");
        setError(true);
        setMessage(t("turnstileError"));
      },
    });
    return () => {
      if (widgetRef.current && window.turnstile) window.turnstile.remove(widgetRef.current);
      widgetRef.current = null;
    };
  }, [scriptReady, t]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError(false);
    if (!siteKey || !turnstileToken) {
      setError(true);
      setMessage(t("securityRequired"));
      return;
    }

    const formData = new FormData(event.currentTarget);
    const payload: RegistrationPayload = {
      email: String(formData.get("email") ?? ""),
      displayName: String(formData.get("displayName") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      countryCode: String(formData.get("countryCode") ?? ""),
      dateOfBirth: String(formData.get("dateOfBirth") ?? ""),
      termsAccepted: formData.get("termsAccepted") === "on",
      turnstileToken,
    };

    setBusy(true);
    try {
      const response = await postRegistration(payload);
      let result: { code?: string; status?: string };
      try {
        result = await response.json() as { code?: string; status?: string };
      } catch {
        throw new Error("INVALID_REGISTRATION_RESPONSE");
      }

      if (!response.ok) {
        setError(true);
        setMessage(registrationErrorMessage(result.code ?? "", response.status, language));
        setTurnstileToken("");
        if (widgetRef.current && window.turnstile) window.turnstile.reset(widgetRef.current);
        return;
      }

      if (result.status !== REGISTRATION_REQUEST_ACCEPTED.status) {
        setError(true);
        setMessage(registrationErrorMessage(result.code ?? "", undefined, language));
        setTurnstileToken("");
        if (widgetRef.current && window.turnstile) window.turnstile.reset(widgetRef.current);
        return;
      }

      // The response is deliberately identical for new and existing accounts.
      // Never redirect or display account-specific details here.
      setError(false);
      setMessage(t("registrationAccepted"));
      setTurnstileToken("");
      if (widgetRef.current && window.turnstile) window.turnstile.reset(widgetRef.current);
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error && caught.message === "INVALID_REGISTRATION_RESPONSE"
        ? t("invalidResponse")
        : requestFailureMessage(caught, t));
      setTurnstileToken("");
      if (widgetRef.current && window.turnstile) window.turnstile.reset(widgetRef.current);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
        onReady={() => setScriptReady(true)}
        onError={() => {
          setError(true);
          setMessage(t("turnstileLoad"));
        }}
      />
      <form onSubmit={submit}>
        <div className="auth-grid">
          <div className="auth-field"><label htmlFor="displayName">{t("registerName")}</label><input id="displayName" name="displayName" autoComplete="nickname" minLength={2} maxLength={40} required placeholder={t("registerNameHint")} /></div>
          <div className="auth-field"><label htmlFor="email">{t("email")}</label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required placeholder="name@example.com" dir="ltr" /></div>
          <div className="auth-field"><label htmlFor="phone">{t("phone")}</label><input id="phone" name="phone" type="tel" autoComplete="tel" required pattern="[+][1-9][0-9]{7,14}" placeholder="+31612345678" title="أدخل الرقم بالصيغة الدولية، مثل +12025550100" dir="ltr" /><span className="auth-hint">{t("phoneHint")}</span></div>
          <div className="auth-field"><label htmlFor="countryCode">{t("country")}</label><input id="countryCode" name="countryCode" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" placeholder="NL" autoCapitalize="characters" dir="ltr" /><span className="auth-hint">{t("countryHint")}</span></div>
          <div className="auth-field"><label htmlFor="dateOfBirth">{t("birth")}</label><input id="dateOfBirth" name="dateOfBirth" type="date" required max={new Date().toISOString().slice(0, 10)} /><span className="auth-hint">{t("ageHint")}</span></div>
        </div>
        <label className="auth-check"><input type="checkbox" name="termsAccepted" required /><span>{t("terms")}</span></label>
        <div className="auth-field auth-field-full">
          <label>{t("security")}</label>
          {siteKey ? <div className="turnstile-slot" ref={slotRef} /> : <p className="auth-hint">{t("turnstileMissing")}</p>}
        </div>
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? t("sendingRegister") : t("submitRegister")}</button>
        <p
          className={"auth-message " + (error ? "error" : "success")}
          role={error ? "alert" : "status"}
          aria-live={error ? "assertive" : "polite"}
          aria-atomic="true"
          data-testid="register-feedback"
          hidden={!message}
        >
          {message || " "}
        </p>
      </form>
    </>
  );
}
