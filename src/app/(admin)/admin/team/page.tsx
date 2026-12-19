import { AdminShell } from "@/components/admin-shell";
import styles from "../admin.module.css";
const roles = [
  { role: "OWNER", access: "كامل — المالك فقط", finance: "نعم" },
  { role: "ADMIN", access: "حسب التفويض المحدد", finance: "لا افتراضياً" },
  { role: "MODERATOR", access: "مراجعة المحتوى والمجتمع", finance: "لا" },
  { role: "SUPPORT", access: "طلبات الدعم المصرح بها", finance: "لا" },
];
export default function TeamAdminPage() {
  return <AdminShell active="team" eyebrow="PEOPLE & GOVERNANCE" title="الفريق والعقود والصلاحيات" description="تصور لإدارة فريق MT ARENA، من الأدوار والمهام والحضور إلى العقود والمستحقات، دون عرض بيانات موظفين فعلية.">
    <section className={styles.ownerNotice}><span className={styles.lock}>FINANCIAL PRIVACY</span><div><h2>البيانات المالية محجوبة افتراضياً</h2><p>لا يرى الموظفون الرواتب أو الأرباح أو المحافظ أو المعاملات. أي تفويض مالي يجب أن يكون محدداً، موثقاً، ومحدود المدة والنطاق، مع فصل الاطلاع عن تنفيذ الدفع.</p></div></section>
    <section className={styles.panel}><div className={styles.sectionTitle}><div><p className={styles.eyebrow}>ROLE ACCESS MATRIX</p><h2>مصفوفة الأدوار المبدئية</h2></div><span className={styles.sample}>مثال تصميمي</span></div><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>الدور</th><th>نطاق الوصول</th><th>الوصول المالي</th></tr></thead><tbody>{roles.map(item => <tr key={item.role}><td><strong>{item.role}</strong></td><td>{item.access}</td><td>{item.finance}</td></tr>)}</tbody></table></div></section>
    <section className={styles.twoCols}><article className={styles.panel}><p className={styles.eyebrow}>STAFF OPERATIONS</p><h2>الحضور والمهام</h2><ul><li>تسجيل الدخول والخروج والاستراحات والمهام المسندة.</li><li>مراجعة العوائق التقنية والإجازات وساعات العمل المتفق عليها.</li><li>لا خصم آلي من الراتب اعتماداً على مدة الجلسة أو شكوى منفردة.</li><li>أي إجراء تأديبي يحتاج أدلة ومراجعة عادلة ومتوافقة مع القانون.</li></ul></article><article className={styles.panel}><p className={styles.eyebrow}>STAFF CONTRACT & LEGAL CENTER</p><h2>العقود والمستحقات</h2><ul><li>أنواع العمل: دوام كامل أو جزئي أو عن بُعد أو مستقل حسب القانون.</li><li>تحديد البلد والقانون المنطبق ونوع العلاقة قبل إنشاء العقد.</li><li>توثيق الدور والأجر والساعات والإجازات والمهام وشروط الدفع.</li><li>مراجعة قانونية محلية قبل اعتماد أي عقد أو خصم أو إنهاء.</li></ul></article></section>
    <p className={styles.disclaimer}>هذه الشاشة لا تنشئ موظفين أو عقوداً ولا تحسب رواتب أو مستحقات. لا تستخدم كبديل عن مراجعة قانون العمل في بلد الموظف.</p>
  </AdminShell>;
}
