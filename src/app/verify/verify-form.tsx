"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

export default function VerifyForm({ initialEmail }: { initialEmail: string }) {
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
      if (!response.ok) throw new Error(result.error || "تعذر التحقق من الرمز.");
      if (result.status !== "VERIFIED") throw new Error("لم يتم تأكيد الحساب. اطلب رمزاً جديداً.");
      setVerified(true);
      setMessage("تم التحقق من بريدك وتفعيل حسابك بنجاح.");
      window.location.assign("/dashboard");
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : "حدث خطأ غير متوقع.");
    } finally { setBusy(false); }
  }

  if (verified) {
    return <div className="auth-message success" role="status"><strong>{message}</strong><p>جارٍ فتح حسابك...</p><Link href="/dashboard">الانتقال إلى حسابي</Link></div>;
  }

  return (
    <form onSubmit={submit}>
      <div className="auth-field auth-field-full">
        <label htmlFor="verify-email">البريد الإلكتروني</label>
        <input id="verify-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} dir="ltr" autoComplete="email" />
      </div>
      <div className="auth-field auth-field-full" style={{ marginTop: 18 }}>
        <label htmlFor="verify-code">رمز التحقق المكوّن من 6 أرقام</label>
        <input id="verify-code" className="verify-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required placeholder="000000" />
        <span className="auth-hint">صلاحية الرمز 10 دقائق. لا تشاركه مع أي شخص.</span>
      </div>
      <button className="auth-submit" style={{ marginTop: 22 }} type="submit" disabled={busy || code.length !== 6}>{busy ? "جارٍ التحقق..." : "تأكيد البريد وتفعيل الحساب"}</button>
      {message && <p className={`auth-message ${error ? "error" : "success"}`} role="alert">{message}</p>}
      <div className="auth-foot"><Link href="/register">العودة إلى التسجيل</Link><Link href="/">الرئيسية</Link></div>
    </form>
  );
}
