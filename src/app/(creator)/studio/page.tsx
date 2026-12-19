import Link from "next/link";
import styles from "./studio.module.css";

const workflow = [
  { number: "01", title: "مسودة", detail: "ابدأ فكرة أو احفظ محتوى قيد الكتابة.", status: "واجهة معاينة" },
  { number: "02", title: "مراجعة المحتوى", detail: "فحص النص والصور والمقاطع قبل النشر.", status: "غير مفعّل" },
  { number: "03", title: "النشر", detail: "لا يظهر المحتوى للأعضاء قبل الموافقة.", status: "غير مفعّل" },
];

const checklist = [
  "عنوان واضح ووصف مناسب",
  "حقوق استخدام الصور والمقاطع",
  "الالتزام بإرشادات المجتمع",
  "عدم تضمين روابط أو عروض مضللة",
];

export default function StudioPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}><span className={styles.mark}>M</span><span><strong>MT ARENA</strong><small>CREATOR STUDIO</small></span></Link>
        <nav className={styles.nav} aria-label="تنقل الاستوديو">
          <Link href="/blog">استكشاف المحتوى</Link>
          <Link href="/">الرئيسية</Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>MT STUDIO / CREATOR WORKSPACE</p>
          <h1>حوّل أفكارك إلى محتوى يستحق المشاهدة.</h1>
          <p className={styles.lead}>مساحة موحدة لتجهيز المقالات والصور والمقاطع، ثم إرسالها للمراجعة قبل ظهورها في مجتمع MT ARENA.</p>
          <div className={styles.actions}>
            <span className={styles.primaryAction}>إنشاء محتوى — معاينة فقط</span>
            <Link className={styles.secondaryAction} href="/blog">عرض المدونة <span aria-hidden="true">←</span></Link>
          </div>
        </div>
        <aside className={styles.heroCard}>
          <span className={styles.cardLabel}>CREATOR STATUS</span>
          <strong>مساحة تجريبية</strong>
          <p>لا يتم حفظ المسودات أو رفع الملفات أو إرسالها للنشر في هذه المرحلة.</p>
          <div className={styles.progress}><span /></div>
          <small>جاهزية واجهة الاستوديو · معاينة</small>
        </aside>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>CONTENT PIPELINE</p><h2>رحلة المحتوى</h2></div><p>خطوات واضحة تحافظ على جودة المحتوى وحقوق أصحابه.</p></div>
        <div className={styles.workflow}>
          {workflow.map((item) => <article className={styles.workflowCard} key={item.number}>
            <span className={styles.number}>{item.number}</span><span className={styles.status}>{item.status}</span>
            <h3>{item.title}</h3><p>{item.detail}</p>
          </article>)}
        </div>
      </section>

      <section className={styles.workspace}>
        <div className={styles.editor}>
          <div className={styles.editorTop}><div><p className={styles.eyebrow}>NEW CONTENT</p><h2>محرر المحتوى</h2></div><span className={styles.previewTag}>واجهة غير متصلة</span></div>
          <label>عنوان المحتوى<input disabled placeholder="مثال: أفضل إعدادات الحساسية للمبتدئين" /></label>
          <label>نوع المحتوى<select disabled defaultValue=""><option value="" disabled>اختر نوع المحتوى</option><option>مقال</option><option>صورة</option><option>فيديو قصير</option><option>دليل وإعدادات</option></select></label>
          <label>وصف أو نص المحتوى<textarea disabled rows={5} placeholder="اكتب الفكرة أو ملخص المحتوى هنا..." /></label>
          <div className={styles.uploadBox}><span aria-hidden="true">＋</span><strong>إضافة صورة أو مقطع</strong><small>رفع الملفات غير متاح في المعاينة الحالية</small></div>
          <button className={styles.submit} type="button" disabled>حفظ المسودة وإرسالها للمراجعة</button>
          <p className={styles.notice}>هذه عناصر تصميم فقط؛ لا تدخل بيانات حقيقية ولا ترفع ملفات في هذه المرحلة.</p>
        </div>
        <aside className={styles.guidelines}>
          <p className={styles.eyebrow}>QUALITY CHECK</p><h2>قبل إرسال المحتوى</h2>
          <p>تساعد هذه القائمة على تجهيز محتوى مفيد وآمن للمجتمع.</p>
          <ul>{checklist.map((item) => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}</ul>
          <Link href="/blog">شاهد أمثلة المحتوى <span aria-hidden="true">←</span></Link>
        </aside>
      </section>

      <footer className={styles.footer}><strong>MT ARENA</strong><span>CREATE WITH PURPOSE. PLAY WITH PASSION.</span><small>الاستوديو قيد التطوير — لا يوجد نشر فعلي حالياً.</small></footer>
    </main>
  );
}
