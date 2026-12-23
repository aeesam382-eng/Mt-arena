import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth-session";
import RegisterForm from "../../register/register-form";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { isLanguage } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const raw = cookies().get("mtarena_language")?.value;
  const language = isLanguage(raw) ? raw : "en";
  return (
    <main className="auth-shell" lang={language} dir={language === "ar" ? "rtl" : "ltr"}>
      <header className="auth-top">
        <Link className="brand" href="/" aria-label="MT ARENA">
          <span className="brand-symbol" aria-hidden="true">M</span>
          <span className="brand-copy"><strong>MT ARENA</strong><small>{uiCopy(language, "brandTagline")}</small></span>
        </Link>
        <LanguageSwitcher />
        <Link className="account-preview" href="/">{uiCopy(language, "backHome")}</Link>
      </header>
      <section className="auth-card">
        <div className="auth-steps"><span className="auth-step active" /><span className="auth-step" /></div>
        <p className="auth-kicker">{uiCopy(language, "registerEyebrow")}</p>
        <h1 className="auth-title">{uiCopy(language, "registerTitle")}</h1>
        <p className="auth-intro">{uiCopy(language, "registerDescription")}</p>
        <RegisterForm />
        <div className="auth-foot"><span>{uiCopy(language, "alreadyAccount")}</span><Link href="/login">{uiCopy(language, "sendCode")}</Link></div>
      </section>
    </main>
  );
}
