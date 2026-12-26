import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import PresenceHeartbeat from "@/components/presence-heartbeat";
import LanguageProvider from "@/components/i18n/language-provider";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { getCurrentUser } from "@/lib/auth-session";
import { isLanguage, type Language } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

export const dynamic = "force-dynamic";

async function getLayoutContext() {
 const user = await getCurrentUser();
 const cookieLanguage = cookies().get("mtarena_language")?.value;
 const language: Language = user?.preferredLanguage && isLanguage(user.preferredLanguage)
   ? user.preferredLanguage
   : isLanguage(cookieLanguage) ? cookieLanguage : "en";
 return { user, language };
}

export async function generateMetadata(): Promise<Metadata> {
 const { language } = await getLayoutContext();
 return {
  title: `MT ARENA | ${uiCopy(language, "metadataTitle")}`,
  description: `MT ARENA — ${uiCopy(language, "metadataDescription")}`,
 };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
 const { user, language } = await getLayoutContext();
 return <html lang={language} dir={language === "ar" ? "rtl" : "ltr"}><head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&family=Orbitron:wght@500;600;700;800;900&family=Rajdhani:wght@400;500;600;700&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet"/></head><body><LanguageProvider initialLanguage={language} accountLanguageIsAuthoritative={Boolean(user)}><LanguageSwitcher />{user ? <PresenceHeartbeat /> : null}{children}</LanguageProvider></body></html>;
}
