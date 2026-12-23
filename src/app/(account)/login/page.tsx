import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth-session";
import { MtIdShell } from "@/components/mt-id-shell";
import LoginForm from "@/components/login-form";
import styles from "../register/account.module.css";
import { isLanguage } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");
  const raw = cookies().get("mtarena_language")?.value;
  const language = isLanguage(raw) ? raw : "en";
  return (
    <MtIdShell eyebrow={uiCopy(language, "loginEyebrow")} title={uiCopy(language, "loginTitle")} description={uiCopy(language, "loginDescription")}>
      <LoginForm />
      <a className={styles.link} href="/register">{uiCopy(language, "registerPrompt")}</a>
    </MtIdShell>
  );
}
