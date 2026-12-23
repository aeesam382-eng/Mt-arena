import Link from "next/link";
import VerifyForm from "../../verify/verify-form";

export const metadata = { title: "تأكيد البريد | MT ARENA" };

export default function VerifyPage({ searchParams }: { searchParams?: { email?: string } }) {
  const email = typeof searchParams?.email === "string" ? searchParams.email : "";
  return (
    <main className="auth-shell">
      <header className="auth-top">
        <Link className="brand" href="/">
          <span className="brand-symbol" aria-hidden="true">M</span>
          <span className="brand-copy"><strong>MT ARENA</strong><small>PLAY • COMPETE • EARN</small></span>
        </Link>
        <Link className="account-preview" href="/">الرئيسية</Link>
      </header>
      <section className="auth-card">
        <div className="auth-steps"><span className="auth-step active" /><span className="auth-step active" /></div>
        <p className="auth-kicker">EMAIL VERIFICATION</p>
        <h1 className="auth-title">أكد بريدك الإلكتروني</h1>
        <p className="auth-intro">أدخل الرمز الذي وصلك من MT ARENA. بعد نجاح التحقق سنفعّل حسابك وننشئ جلسة دخول آمنة.</p>
        <VerifyForm initialEmail={email} />
      </section>
    </main>
  );
}
