"use client";

import { FormEvent, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { uiCopy } from "@/lib/ui-copy";

function getSafeNextPath(): string {
  const raw = new URLSearchParams(window.location.search).get("next");
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || raw.includes("://")) return "/";
  try {
    const target = new URL(raw, window.location.origin);
    if ((target.protocol !== "http:" && target.protocol !== "https:") || target.origin !== window.location.origin) return "/";
    return target.pathname + target.search + target.hash;
  } catch {
    return "/";
  }
}

export default function LoginForm() {
  const { language } = useLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"EMAIL" | "CODE">("EMAIL");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError(false);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("loginError"));
      setStep("CODE");
      setMessage(result.message || t("codeHint"));
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : t("loginError"));
    } finally { setBusy(false); }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError(false);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, purpose: "LOGIN" }),
      });
      const result = await response.json();
      if (!response.ok || result.status !== "VERIFIED") throw new Error(t("verifyError"));
      window.location.assign(getSafeNextPath());
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : t("verifyError"));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={step === "EMAIL" ? requestCode : verifyCode}>
      <div className="auth-field auth-field-full">
        <label htmlFor="login-email">{t("email")}</label>
        <input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} dir="ltr" autoComplete="email" disabled={step === "CODE"} />
      </div>
      {step === "CODE" && (
        <div className="auth-field auth-field-full" style={{ marginTop: 18 }}>
          <label htmlFor="login-code">{t("code")}</label>
          <input id="login-code" className="verify-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required placeholder="000000" />
          <span className="auth-hint">{t("codeHint")}</span>
        </div>
      )}
      <button className="auth-submit" style={{ marginTop: 22 }} type="submit" disabled={busy || (step === "CODE" && code.length !== 6)}>
        {busy ? t("wait") : step === "EMAIL" ? t("sendCode") : t("verifyLogin")}
      </button>
      {step === "CODE" && (
        <button className="auth-submit" style={{ marginTop: 10, background: "transparent", border: "1px solid rgb(212 175 55 / 35%)", color: "var(--gold)" }} type="button" disabled={busy} onClick={() => { setStep("EMAIL"); setCode(""); setMessage(""); }}>
          {t("changeEmail")}
        </button>
      )}
      {message && <p className={`auth-message ${error ? "error" : "success"}`} role="status">{message}</p>}
    </form>
  );
}
