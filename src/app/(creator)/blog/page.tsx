import Link from "next/link";
import styles from "./blog.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";

export default async function BlogPage() {
  const language = await getRequestLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const arrow = language === "ar" ? "→" : "←";

  const articles = [
    { category: "blogCatGuides", title: "blogArticle1", excerpt: "blogExcerpt1", type: "blogTypeGuide", read: "blogRead5", tone: "gold" },
    { category: "blogCatCreator", title: "blogArticle2", excerpt: "blogExcerpt2", type: "blogTypeCreator", read: "blogRead4", tone: "purple" },
    { category: "blogCatCommunity", title: "blogArticle3", excerpt: "blogExcerpt3", type: "blogTypeCommunity", read: "blogRead3", tone: "blue" },
  ] as const;

  const categories = ["blogAll", "blogGuides", "blogSettings", "blogCreators", "blogNews"] as const;

  return (
    <main className={styles.page} lang={language} dir={language === "ar" ? "rtl" : "ltr"}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <span className={styles.mark}>M</span>
          <span>
            <strong>MT ARENA</strong>
            <small>{t("blogBrandLabel")}</small>
          </span>
        </Link>
        <nav>
          <Link href="/studio">MT Studio</Link>
          <Link href="/">{t("home")}</Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <p className={styles.eyebrow}>{t("blogEyebrow")}</p>
        <h1>{t("blogTitle")}</h1>
        <p>{t("blogDescription")}</p>
        <Link className={styles.cta} href="/studio">
          {t("blogOpenStudio")} <span aria-hidden="true">{arrow}</span>
        </Link>
      </section>

      <section className={styles.content}>
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>{t("blogExplore")}</p>
            <h2>{t("blogHeading")}</h2>
          </div>
          <span className={styles.preview}>{t("blogSamples")}</span>
        </div>

        <div
          className={styles.filters}
          role="group"
          aria-label={t("blogHeading")}
        >
          {categories.map((category, index) => (
            <span
              className={index === 0 ? styles.activeFilter : styles.filter}
              key={category}
            >
              {t(category)}
            </span>
          ))}
        </div>

        <div className={styles.grid}>
          {articles.map((article, index) => (
            <article className={styles.article} key={article.title}>
              <div className={`${styles.art} ${article.tone}`}>
                <span>MT / 0{index + 1}</span>
                <strong>{t(article.category)}</strong>
                <small>{t("brandTagline")}</small>
              </div>

              <div className={styles.articleBody}>
                <div className={styles.meta}>
                  <span>{t(article.type)}</span>
                  <span>{t(article.read)}</span>
                </div>
                <h3>{t(article.title)}</h3>
                <p>{t(article.excerpt)}</p>
                <span className={styles.readMore}>
                  {t("blogRead")} <span aria-hidden="true">{arrow}</span>
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.creatorCallout}>
        <div>
          <p className={styles.eyebrow}>{t("blogKnowledgeEyebrow")}</p>
          <h2>{t("blogCalloutTitle")}</h2>
          <p>{t("blogCalloutDesc")}</p>
        </div>
        <Link href="/studio">
          {t("blogOpenStudio")} <span aria-hidden="true">{arrow}</span>
        </Link>
      </section>

      <footer className={styles.footer}>
        <strong>MT ARENA</strong>
        <span>{t("blogCommunityTagline")}</span>
        <small>{t("blogFooter")}</small>
      </footer>
    </main>
  );
}
