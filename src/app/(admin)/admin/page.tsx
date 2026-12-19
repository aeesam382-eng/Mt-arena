import Link from "next/link";
import { AdminShell } from "@/components/admin-shell";
import styles from "./admin.module.css";
const indicators = [
  { label: "الأعضاء المسجلون", value: "—", note: "لا توجد بيانات تشغيل متصلة" },
  { label: "البطولات النشطة", value: "—", note: "تظهر بعد ربط نظام البطولات" },
  { label: "حملات الترويج", value: "—", note: "لا توجد حملات منشورة" },
  { label: "طلبات الفريق", value: "—", note: "لا توجد طلبات فعلية" },
];
const modules = [
  { href: "/admin/tournaments", code: "01", title: "إدارة البطولات", body: "إعداد المسابقات، مراجعة المشاركات، النتائج وحالات التسجيل.", status: "واجهة أولية" },
  { href: "/admin/business", code: "02", title: "الإعلانات والرعايات وVIP", body: "مساحات الإعلانات، الحملات التجارية، وباقات صناع المحتوى.", status: "واجهة أولية" },
  { href: "/admin/team", code: "03", title: "الفريق والعقود", body: "الأدوار، الصلاحيات، الحضور، المهام والعقود ومستحقات الموظفين.", status: "واجهة أولية" },
];
export default function AdminOverviewPage() {
  return <AdminShell active="overview" eyebrow="BUSINESS & ADMINISTRATION" title="مركز إدارة MT ARENA" description="نظرة موحدة على وحدات الأعمال والتشغيل. هذه لوحة تصميمية لا تعرض أرقاماً حقيقية ولا تنفذ إجراءات إدارية.">
    <section className={styles.metrics}>{indicators.map(item => <article className={styles.metric} key={item.label}><span>{item.label}</span><strong>{item.value}</strong><small>{item.note}</small></article>)}</section>
    <section className={styles.section}><div className={styles.sectionTitle}><div><p className={styles.eyebrow}>CONTROL MODULES</p><h2>وحدات الإدارة</h2></div><span className={styles.sample}>تصميم أولي</span></div>
      <div className={styles.modules}>{modules.map(item => <Link className={styles.module} href={item.href} key={item.code}><div className={styles.moduleTop}><span>{item.code}</span><span className={styles.moduleStatus}>{item.status}</span></div><h3>{item.title}</h3><p>{item.body}</p><span className={styles.open}>فتح الوحدة ←</span></Link>)}</div>
    </section>
    <section className={styles.ownerNotice}><span className={styles.lock}>OWNER ONLY</span><div><h2>خصوصية الإدارة المالية</h2><p>بيانات الأرباح، الأرصدة، المدفوعات والرواتب تبقى للمالك افتراضياً. لا تمنح الموظفين صلاحيات مالية إلا بتفويض محدد وموثق، مع فصل صلاحية الاطلاع عن صلاحية التنفيذ.</p></div></section>
    <section className={styles.roadmap}><p className={styles.eyebrow}>SAFE ROLLOUT</p><h2>لا تفعيل قبل اكتمال الحماية</h2><p>كل وحدة ستظل في وضع المعاينة حتى تتوفر المصادقة الفعلية، والتحقق من الصلاحيات على الخادم، وسجلات التدقيق، والاختبارات اللازمة.</p></section>
  </AdminShell>;
}
