import Link from "next/link";
import { MtIdShell } from "@/components/mt-id-shell";
import styles from "../register/account.module.css";

export default function VerifyPage() {
  return (
    <MtIdShell
      eyebrow="SECURE VERIFICATION"
      title="تحقق من بريدك الإلكتروني"
      description="ستظهر هنا خطوة إدخال رمز التحقق بعد ربط خدمة البريد والحماية."
    >
      <div className={styles.notice} role="status">
        <strong>خدمة التحقق قيد البناء</strong>
        <p>لا يوجد رمز صالح حالياً، ولا يتم إرسال أي بريد من هذه الصفحة. لن نعرض أو نسجل رموز التحقق في المتصفح.</p>
      </div>
      <div className={styles.steps}>
        <span>الرمز: 6 أرقام</span>
        <span>الصلاحية المستهدفة: 10 دقائق</span>
        <span>محاولات محدودة مع حماية من التخمين</span>
      </div>
      <Link className={styles.link} href="/register">العودة إلى صفحة إنشاء الحساب</Link>
    </MtIdShell>
  );
}
