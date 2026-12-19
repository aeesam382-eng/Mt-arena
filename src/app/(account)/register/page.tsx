import Link from "next/link";
import { MtIdShell } from "@/components/mt-id-shell";
import styles from "./account.module.css";

export default function RegisterPage() {
  return (
    <MtIdShell
      eyebrow="CREATE YOUR MT ID"
      title="ابدأ رحلتك في MT ARENA"
      description="هوية واحدة تفتح لك الطريق إلى مجتمعات ألعاب وتجارب متعددة."
    >
      <div className={styles.notice} role="status">
        <strong>التسجيل غير مفعّل بعد</strong>
        <p>هذه واجهة تمهيدية فقط. لن نطلب منك بيانات شخصية قبل اكتمال نظام التحقق والحماية.</p>
      </div>
      <div className={styles.steps}>
        <span>01 — البريد الإلكتروني والتحقق</span>
        <span>02 — إعداد MT ID</span>
        <span>03 — إضافة ملف اللعبة</span>
      </div>
      <Link className={styles.link} href="/login">لديك حساب؟ انتقل إلى تسجيل الدخول</Link>
    </MtIdShell>
  );
}
