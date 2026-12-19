import Link from "next/link";
import { MtIdShell } from "@/components/mt-id-shell";
import styles from "../register/account.module.css";

const profileItems = [
  ["MT ID", "سيتم إنشاؤه بعد تفعيل الحساب"],
  ["المستوى", "المستوى 1 — معاينة"],
  ["ملفات الألعاب", "لم تتم إضافة أي لعبة"],
  ["البطولات", "لا توجد مشاركات بعد"],
];

export default function DashboardPreviewPage() {
  return (
    <MtIdShell
      eyebrow="YOUR PLAYER IDENTITY"
      title="ملف MT ID"
      description="معاينة شكل مساحة اللاعب. هذه الصفحة ليست حساباً حقيقياً ولا تعرض بيانات مستخدم."
    >
      <div className={styles.profileHead}>
        <div className={styles.avatar} aria-hidden="true">M</div>
        <div><strong>لاعب MT ARENA</strong><span>ملف تجريبي غير مرتبط بحساب</span></div>
      </div>
      <div className={styles.profileGrid}>
        {profileItems.map(([label, value]) => (
          <div className={styles.profileItem} key={label}>
            <span>{label}</span><strong>{value}</strong>
          </div>
        ))}
      </div>
      <p className={styles.disclaimer}>ستُحمى بيانات الملف وتُعرض وفق صلاحيات الحساب بعد تنفيذ المصادقة والجلسات.</p>
      <Link className={styles.link} href="/register">إنشاء MT ID عند فتح التسجيل</Link>
    </MtIdShell>
  );
}
