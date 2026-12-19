import { AdminShell } from "@/components/admin-shell";
import styles from "../admin.module.css";
const offers = [
  { code: "AD", title: "مساحات الإعلانات", description: "إدارة مواضع إعلانية واضحة ومتوافقة مع متطلبات الموافقة والخصوصية." },
  { code: "SP", title: "الرعايات والحملات", description: "ملفات الرعاة، نطاق الحملة، المواد الإبداعية، الموافقات وقياس الأداء." },
  { code: "VIP", title: "MT VIP & LIVE", description: "باقات صناع المحتوى، مزايا البث، والتثبيت المجاني لقنوات OWNER منفصل عن الترويج المدفوع." },
  { code: "CR", title: "ترويج صناع المحتوى", description: "طلبات الترويج المدفوع، مدة الحملة، المراجعة، الإفصاح ونتائجها." },
];
export default function BusinessAdminPage() {
  return <AdminShell active="business" eyebrow="REVENUE & PARTNERSHIPS" title="الإعلانات والرعايات وVIP" description="تصور إداري لمصادر الدخل التجارية مع فصل واضح بين قنوات OWNER الرسمية وخدمات الترويج المدفوعة للآخرين.">
    <section className={styles.ownerNotice}><span className={styles.lock}>OWNER FINANCE</span><div><h2>لوحة مالية خاصة بالمالك</h2><p>لا تعرض هذه الواجهة إيرادات أو أرصدة أو بيانات دفع. عند التنفيذ ستكون جميع البيانات المالية للـ OWNER افتراضياً، مع صلاحيات موظفين ضيقة عند الحاجة.</p></div></section>
    <div className={styles.offerGrid}>{offers.map(offer => <article className={styles.offer} key={offer.code}><div className={styles.offerTop}><span>{offer.code}</span><small>غير متصل</small></div><h2>{offer.title}</h2><p>{offer.description}</p><span className={styles.disabledAction}>إعداد الوحدة — غير مفعّل</span></article>)}</div>
    <section className={styles.twoCols}><article className={styles.panel}><p className={styles.eyebrow}>AD POLICY GUARDRAILS</p><h2>ضوابط الإعلانات</h2><ul><li>عدم مكافأة النقر أو التفاعل المصطنع مع الإعلانات العادية.</li><li>عدم ربط مشاهدة الإعلان العادي بمكافآت خارج شروط المنصة الإعلانية.</li><li>إظهار الإفصاح الإعلاني بوضوح واحترام موافقة المستخدم.</li><li>إيقاف أي حملة لا تلتزم بالسياسات أو حقوق المحتوى.</li></ul></article><article className={styles.panel}><p className={styles.eyebrow}>OWNER CHANNELS ≠ PAID PROMOTION</p><h2>فصل القنوات والترويج</h2><p>MT OFFICIAL CHANNELS مخصصة لقنوات المالك الرسمية وتُعرض كقنوات مملوكة للمنصة. أما MT CREATOR PROMOTION فهي خدمة منفصلة مدفوعة لصناع المحتوى الآخرين.</p><span className={styles.note}>لا يتم احتساب قناة OWNER كحملة مدفوعة لطرف ثالث.</span></article></section>
  </AdminShell>;
}
