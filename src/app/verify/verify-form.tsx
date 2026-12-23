"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/i18n/language-provider";
import { uiCopy } from "@/lib/ui-copy";

export default function VerifyForm({ initialEmail }: { initialEmail: string }) {
  const { language } = useLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError(false);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, purpose: "REGISTER" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("verifyError"));
      if (result.status !== "VERIFIED") throw new Error(t("verifyError"));
      setVerified(true);
      setMessage(t("verifySuccess"));
      window.location.assign("/");
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : t("unexpected"));
    } finally { setBusy(false); }
  }

  if (verified) {
    return <div className="auth-message success" role="status"><strong>{message}</strong><p>جارٍ فتح الردهة الرئيسية...</p><Link href="/">الانتقال إلى MT ARENA</Link></div>;
  }

  return (
    <form onSubmit={submit}>
      <div className="auth-field auth-field-full">
        <label htmlFor="verify-email">{t("email")}</label>
        <input id="verify-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} dir="ltr" autoComplete="email" />
      </div>
      <div className="auth-field auth-field-full" style={{ marginTop: 18 }}>
        <label htmlFor="verify-code">{t("code")}</label>
        <input id="verify-code" className="verify-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required placeholder="000000" />
        <span className="auth-hint">{t("codePrivacy")}</span>
      </div>
      <button className="auth-submit" style={{ marginTop: 22 }} type="submit" disabled={busy || code.length !== 6}>{busy ? t("verifying") : t("verifySubmit")}</button>
      {message && <p className={`auth-message ${error ? "error" : "success"}`} role="alert">{message}</p>}
      <div className="auth-foot"><Link href="/register">{t("goRegister")}</Link><Link href="/">{t("home")}</Link></div>
    </form>
  );
}
