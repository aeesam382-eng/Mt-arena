"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Script from "next/script";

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

export default function RegisterForm() {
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
        setMessage("انقطع اتصال التحقق مؤقتاً. يحاول Cloudflare إعادة المحاولة تلقائياً؛ انتظر قليلاً قبل المحاولة مجدداً.");
      },
    });
    return () => {
      if (widgetRef.current && window.turnstile) window.turnstile.remove(widgetRef.current);
      widgetRef.current = null;
    };
  }, [scriptReady]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError(false);
    if (!siteKey || !turnstileToken) {
      setError(true);
      setMessage("أكمل التحقق الأمني أولاً. إذا لم يظهر مربع التحقق، راجع إعدادات Cloudflare ثم حاول مجدداً.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const payload = {
      email: String(form.get("email") ?? ""),
      displayName: String(form.get("displayName") ?? ""),
      phone: String(form.get("phone") ?? ""),
      countryCode: String(form.get("countryCode") ?? ""),
      gamePlayerId: String(form.get("gamePlayerId") ?? ""),
      dateOfBirth: String(form.get("dateOfBirth") ?? ""),
      termsAccepted: form.get("termsAccepted") === "on",
      turnstileToken,
    };
    setBusy(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      let result: { error?: string; status?: string };
      try {
        result = await response.json() as { error?: string; status?: string };
      } catch {
        throw new Error("تعذر قراءة رد خدمة التسجيل. لم يتم تأكيد إرسال الرمز؛ حاول مجدداً.");
      }
      if (!response.ok) throw new Error(result.error || "تعذر بدء التسجيل. حاول مجدداً.");
      if (result.status !== "CODE_SENT") throw new Error("لم يتم تأكيد إرسال الرمز. لم تنتقل إلى الخطوة التالية؛ حاول مجدداً.");
      window.location.assign(\`/verify?email=\${encodeURIComponent(payload.email.trim().toLowerCase())}\`);
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : "حدث خطأ غير متوقع. حاول لاحقاً.");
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
          setMessage("تعذر تحميل خدمة التحقق من Cloudflare. تحقق من اتصال الشبكة ثم حاول مجدداً دون تحديث الصفحة.");
        }}
      />
      <form onSubmit={submit}>
        <div className="auth-grid">
          <div className="auth-field"><label htmlFor="displayName">اسم اللاعب</label><input id="displayName" name="displayName" autoComplete="nickname" minLength={2} maxLength={40} required placeholder="الاسم الذي سيظهر للاعبين" /></div>
          <div className="auth-field"><label htmlFor="email">البريد الإلكتروني</label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required placeholder="name@example.com" dir="ltr" /></div>
          <div className="auth-field"><label htmlFor="phone">رقم الهاتف الدولي</label><input id="phone" name="phone" type="tel" autoComplete="tel" required pattern="[+][1-9][0-9]{7,14}" placeholder="+31612345678" title="أدخل الرقم بالصيغة الدولية، مثل +31687013026" dir="ltr" /><span className="auth-hint">اكتب الرقم مع رمز الدولة، مثل +31 أو +218.</span></div>
          <div className="auth-field"><label htmlFor="countryCode">رمز الدولة</label><input id="countryCode" name="countryCode" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" placeholder="NL" autoCapitalize="characters" dir="ltr" /><span className="auth-hint">رمز ISO من حرفين، مثل NL أو LY.</span></div>
          <div className="auth-field"><label htmlFor="gamePlayerId">PUBG Mobile Player ID</label><input id="gamePlayerId" name="gamePlayerId" required minLength={5} maxLength={20} pattern="[0-9]{5,20}" inputMode="numeric" placeholder="Enter your numeric PUBG ID" dir="ltr" /><span className="auth-hint">Use 5–20 digits. Each PUBG Mobile ID can be linked to one account only.</span></div>
          <div className="auth-field"><label htmlFor="dateOfBirth">تاريخ الميلاد</label><input id="dateOfBirth" name="dateOfBirth" type="date" required max={new Date().toISOString().slice(0, 10)} /><span className="auth-hint">الحد الأدنى للعمر في نسخة الاختبار 16 سنة.</span></div>
        </div>
        <label className="auth-check"><input type="checkbox" name="termsAccepted" required /><span>أوافق على شروط الاستخدام وسياسة الخصوصية، وأؤكد أن البيانات التي أدخلتها صحيحة.</span></label>
        <div className="auth-field auth-field-full">
          <label>التحقق الأمني</label>
          {siteKey ? <div className="turnstile-slot" ref={slotRef} /> : <p className="auth-hint">مفتاح Cloudflare Turnstile العام غير مضبوط في Preview بعد. أضف NEXT_PUBLIC_TURNSTILE_SITE_KEY إلى Preview ثم أعد النشر.</p>}
        </div>
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? "جارٍ إرسال رمز التحقق..." : "إنشاء الحساب وإرسال الرمز"}</button>
        <p
          className={\`auth-message \${error ? "error" : "success"}\`}
          role="alert"
          aria-live="assertive"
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
