import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { MtIdShell } from "@/components/mt-id-shell";
import LoginForm from "@/components/login-form";
import styles from "../register/account.module.css";

export const metadata = { title: "تسجيل الدخول | MT ARENA" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <MtIdShell
      eyebrow="WELCOME BACK"
      title="مرحباً بعودتك"
      description="ادخل إلى حسابك باستخدام بريدك الإلكتروني ورمز تحقق مؤقت، دون كلمة مرور."
    >
      <LoginForm />
      <LinkRegister />
    </MtIdShell>
  );
}

function LinkRegister() {
  return <a className={styles.link} href="/register">ليس لديك MT ID؟ أنشئ حساب لاعب</a>;
}
