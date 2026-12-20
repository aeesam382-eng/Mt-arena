"use client";

import { FormEvent, useState } from "react";

export default function LoginForm() {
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
      if (!response.ok) throw new Error(result.error || "تعذر معالجة الطلب. حاول لاحقاً.");
      setStep("CODE");
      setMessage(result.message || "إذا كان البريد مرتبطاً بحساب مفعّل، فسيصلك رمز الدخول خلال قليل.");
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : "تعذر معالجة الطلب.");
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
      if (!response.ok || result.status !== "VERIFIED") {
        throw new Error("تعذر التحقق من الرمز. تأكد منه أو اطلب رمزاً جديداً.");
      }
      window.location.assign("/dashboard");
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : "تعذر التحقق من الرمز.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={step === "EMAIL" ? requestCode : verifyCode}>
      <div className="auth-field auth-field-full">
        <label htmlFor="login-email">البريد الإلكتروني</label>
        <input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} dir="ltr" autoComplete="email" disabled={step === "CODE"} />
      </div>
      {step === "CODE" && (
        <div className="auth-field auth-field-full" style={{ marginTop: 18 }}>
          <label htmlFor="login-code">رمز الدخول المكوّن من 6 أرقام</label>
          <input id="login-code" className="verify-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required placeholder="000000" />
          <span className="auth-hint">إذا كان البريد لحساب مفعّل، أدخل الرمز الذي وصلك. صلاحية الرمز 10 دقائق.</span>
        </div>
      )}
      <button className="auth-submit" style={{ marginTop: 22 }} type="submit" disabled={busy || (step === "CODE" && code.length !== 6)}>
        {busy ? "يرجى الانتظار..." : step === "EMAIL" ? "إرسال رمز الدخول" : "تأكيد الرمز وتسجيل الدخول"}
      </button>
      {step === "CODE" && (
        <button className="auth-submit" style={{ marginTop: 10, background: "transparent", border: "1px solid rgb(250 204 21 / 35%)", color: "#facc15" }} type="button" disabled={busy} onClick={() => { setStep("EMAIL"); setCode(""); setMessage(""); }}>
          تغيير البريد الإلكتروني
        </button>
      )}
      {message && <p className={`auth-message ${error ? "error" : "success"}`} role="status">{message}</p>}
    </form>
  );
}
