import Link from "next/link";
import { cookies } from "next/headers";
import VerifyForm from "../../verify/verify-form";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { isLanguage } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

export const dynamic = "force-dynamic";

export default function VerifyPage({ searchParams }: { searchParams?: { email?: string } }) {
  const email = typeof searchParams?.email === "string" ? searchParams.email : "";
  const raw = cookies().get("mtarena_language")?.value;
  const language = isLanguage(raw) ? raw : "en";
  return (
    <main className="auth-shell" lang={language} dir={language === "ar" ? "rtl" : "ltr"}>
      <header className="auth-top">
        <Link className="brand" href="/">
          <span className="brand-symbol" aria-hidden="true">M</span>
          <span className="brand-copy"><strong>MT ARENA</strong><small>{uiCopy(language, "brandTagline")}</small></span>
        </Link>
        <LanguageSwitcher />
        <Link className="account-preview" href="/">{uiCopy(language, "home")}</Link>
      </header>
      <section className="auth-card">
        <div className="auth-steps"><span className="auth-step active" /><span className="auth-step active" /></div>
        <p className="auth-kicker">{uiCopy(language, "verifyEyebrow")}</p>
        <h1 className="auth-title">{uiCopy(language, "verifyTitle")}</h1>
        <p className="auth-intro">{uiCopy(language, "verifyDescription")}</p>
        <VerifyForm initialEmail={email} />
      </section>
    </main>
  );
}
