import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import RegisterForm from "../../register/register-form";

export const metadata = { title: "إنشاء حساب | MT ARENA" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main className="auth-shell">
      <header className="auth-top">
        <Link className="brand" href="/" aria-label="MT ARENA — الرئيسية">
          <span className="brand-symbol" aria-hidden="true">M</span>
          <span className="brand-copy"><strong>MT ARENA</strong><small>PLAY • COMPETE • EARN</small></span>
        </Link>
        <Link className="account-preview" href="/">العودة للرئيسية</Link>
      </header>
      <section className="auth-card">
        <div className="auth-steps"><span className="auth-step active" /><span className="auth-step" /></div>
        <p className="auth-kicker">CREATE YOUR MT ID</p>
        <h1 className="auth-title">ابدأ رحلتك في MT ARENA</h1>
        <p className="auth-intro">أنشئ هويتك كلاعب. سنرسل رمز تحقق إلى بريدك الإلكتروني قبل تفعيل الحساب. التسجيل في هذه المرحلة مخصص لاختبارات Preview.</p>
        <RegisterForm />
        <div className="auth-foot"><span>لديك حساب بالفعل؟</span><Link href="/login">تسجيل الدخول</Link></div>
      </section>
    </main>
  );
}
