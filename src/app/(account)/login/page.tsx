import Link from "next/link";
import { MtIdShell } from "@/components/mt-id-shell";
import styles from "../register/account.module.css";

export default function LoginPage() {
  return (
    <MtIdShell
      eyebrow="WELCOME BACK"
      title="مرحباً بعودتك"
      description="سيكون الدخول إلى MT ARENA عبر بريدك الإلكتروني ورمز تحقق مؤقت."
    >
      <div className={styles.notice} role="status">
        <strong>تسجيل الدخول غير مفعّل بعد</strong>
        <p>لن نطلب كلمة مرور للعبة أو بيانات دخول خارجية. سيُفعّل الدخول بعد بناء خدمة OTP واختبارها.</p>
      </div>
      <div className={styles.steps}>
        <span>01 — أدخل بريدك الإلكتروني</span>
        <span>02 — استلم رمز تحقق صالحاً لمدة محدودة</span>
        <span>03 — أكّد هويتك للوصول إلى حسابك</span>
      </div>
      <Link className={styles.link} href="/register">ليس لديك MT ID؟ أنشئ حساباً عند فتح التسجيل</Link>
    </MtIdShell>
  );
}
