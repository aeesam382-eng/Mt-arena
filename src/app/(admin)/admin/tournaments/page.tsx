import { AdminShell } from "@/components/admin-shell";
import styles from "../admin.module.css";
const rows = [
  { name: "بطولة المجتمع التجريبية", game: "مجتمع لعبة — مثال", state: "مسودة", stateClass: "draft", players: "—", date: "غير محدد" },
  { name: "تحدي نهاية الأسبوع", game: "مجتمع لعبة — مثال", state: "مجدولة", stateClass: "scheduled", players: "—", date: "غير محدد" },
  { name: "كأس MT المفتوح", game: "مجتمع لعبة — مثال", state: "بانتظار الإعداد", stateClass: "pending", players: "—", date: "غير محدد" },
];
export default function TournamentAdminPage() {
  return <AdminShell active="tournaments" eyebrow="COMPETITION OPERATIONS" title="إدارة البطولات" description="هيكل إداري لإعداد البطولات ومراجعة التسجيلات والنتائج. لا توجد بطولة حقيقية أو تسجيلات متصلة حالياً.">
    <section className={styles.toolbar}><div><strong>قائمة البطولات</strong><small>نماذج توضيحية وليست سجلات فعلية</small></div><span className={styles.disabledAction}>＋ إنشاء بطولة — غير مفعّل</span></section>
    <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>البطولة</th><th>المجتمع</th><th>الحالة</th><th>المشاركون</th><th>التاريخ</th></tr></thead><tbody>{rows.map(row => <tr key={row.name}><td><strong>{row.name}</strong></td><td>{row.game}</td><td><span className={`${styles.state} ${styles[row.stateClass]}`}>{row.state}</span></td><td>{row.players}</td><td>{row.date}</td></tr>)}</tbody></table></div>
    <section className={styles.twoCols}><article className={styles.panel}><p className={styles.eyebrow}>TOURNAMENT CHECKLIST</p><h2>قبل فتح التسجيل</h2><ul><li>تحديد اللعبة والمجتمع وقواعد المشاركة.</li><li>تحديد الجوائز والشروط ومصدر التمويل.</li><li>آلية التحقق من نتائج المباريات والاعتراضات.</li><li>مراجعة سياسات ناشر اللعبة والقوانين المحلية.</li></ul></article><article className={styles.panel}><p className={styles.eyebrow}>FAIR PLAY</p><h2>نزاهة المنافسة</h2><p>يجب توثيق القرارات والنتائج، وتوفير آلية اعتراض عادلة، ومنع تضارب المصالح أو تعديل النتائج دون سجل تدقيق.</p><span className={styles.note}>التشغيل سيظل معطلاً حتى اكتمال هذه الضوابط.</span></article></section>
  </AdminShell>;
}
