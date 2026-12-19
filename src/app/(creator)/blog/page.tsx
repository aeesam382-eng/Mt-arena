import Link from "next/link";
import styles from "./blog.module.css";

const articles = [
  { category: "GAME GUIDES", title: "كيف تبني أسلوب لعب ثابتاً؟", excerpt: "مبادئ عامة للتدريب، مراجعة الأداء، وتطوير قرارات اللعب خطوة بخطوة.", type: "دليل", read: "5 دقائق", tone: "gold" },
  { category: "CREATOR NOTES", title: "من فكرة بسيطة إلى محتوى مفيد", excerpt: "خطوات إعداد مقال أو فيديو قصير يضيف قيمة حقيقية إلى مجتمع اللاعبين.", type: "صنّاع المحتوى", read: "4 دقائق", tone: "purple" },
  { category: "COMMUNITY", title: "شارك معرفتك باحترام", excerpt: "إرشادات مختصرة للنقاش البنّاء ونشر الإعدادات والتجارب الشخصية.", type: "المجتمع", read: "3 دقائق", tone: "blue" },
];

const categories = ["الكل", "أدلة الألعاب", "إعدادات وتجارب", "صنّاع المحتوى", "أخبار المجتمع"];

export default function BlogPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}><span className={styles.mark}>M</span><span><strong>MT ARENA</strong><small>COMMUNITY JOURNAL</small></span></Link>
        <nav><Link href="/studio">MT Studio</Link><Link href="/">الرئيسية</Link></nav>
      </header>
      <section className={styles.hero}>
        <p className={styles.eyebrow}>MT ARENA / COMMUNITY JOURNAL</p>
        <h1>معرفة اللاعبين، <span>تصنع مجتمعاً أقوى.</span></h1>
        <p>أدلة وتجارب وإعدادات ومحتوى من المجتمع — مساحة منظمة للمشاركة والتعلّم واكتشاف المبدعين.</p>
        <Link className={styles.cta} href="/studio">ابدأ إعداد محتواك <span aria-hidden="true">←</span></Link>
      </section>
      <section className={styles.content}>
        <div className={styles.heading}><div><p className={styles.eyebrow}>EXPLORE THE JOURNAL</p><h2>اكتشف المحتوى</h2></div><span className={styles.preview}>نماذج تصميمية — ليست منشورات فعلية</span></div>
        <div className={styles.filters} aria-label="تصنيفات المدونة">{categories.map((category,index)=><span className={index===0?styles.activeFilter:styles.filter} key={category}>{category}</span>)}</div>
        <div className={styles.grid}>
          {articles.map((article,index)=><article className={styles.article} key={article.title}>
            <div className={`${styles.art} ${article.tone}`}><span>MT / 0{index+1}</span><strong>{article.category}</strong><small>PLAY • COMPETE • EARN</small></div>
            <div className={styles.articleBody}><div className={styles.meta}><span>{article.type}</span><span>{article.read}</span></div><h3>{article.title}</h3><p>{article.excerpt}</p><span className={styles.readMore}>استكشف قريباً <span aria-hidden="true">←</span></span></div>
          </article>)}
        </div>
      </section>
      <section className={styles.creatorCallout}><div><p className={styles.eyebrow}>YOUR KNOWLEDGE MATTERS</p><h2>لديك تجربة تستحق المشاركة؟</h2><p>جهّز مقالك أو دليلك في MT Studio. سيخضع المحتوى للمراجعة قبل النشر عند تفعيل الخدمة.</p></div><Link href="/studio">افتح الاستوديو <span aria-hidden="true">←</span></Link></section>
      <footer className={styles.footer}><strong>MT ARENA</strong><span>COMMUNITY FIRST. CONTENT WITH VALUE.</span><small>المدونة قيد التطوير — المحتوى المعروض أمثلة توضيحية فقط.</small></footer>
    </main>
  );
}
