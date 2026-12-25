import Link from "next/link";
import styles from "./studio.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";

export default async function StudioPage() {
  const language = await getRequestLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const workflow = [
    { number: "01", title: "studioDraft", detail: "studioDraftDesc", status: "studioPreview" },
    { number: "02", title: "studioReview", detail: "studioReviewDesc", status: "studioNotConnected" },
    { number: "03", title: "studioPublish", detail: "studioPublishDesc", status: "studioNotConnected" },
  ] as const;
  const checklist = ["studioRule1", "studioRule2", "studioRule3", "studioRule4"] as const;
  return (
    <main className={styles.page} lang={language} dir={language === "ar" ? "rtl" : "ltr"}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}><span className={styles.mark}>M</span><span><strong>MT ARENA</strong><small>{t("studioBrandLabel")}</small></span></Link>
        <nav className={styles.nav} aria-label={t("studioEyebrow")}><Link href="/blog">{t("studioExplore")}</Link><Link href="/">{t("home")}</Link></nav>
      </header>
      <section className={styles.hero}>
        <div><p className={styles.eyebrow}>{t("studioEyebrow")}</p><h1>{t("studioTitle")}</h1><p className={styles.lead}>{t("studioDesc")}</p>
          <div className={styles.actions}><span className={styles.primaryAction}>{t("studioEditor")} — {t("studioPreview")}</span><Link className={styles.secondaryAction} href="/blog">{t("studioExplore")} <span aria-hidden="true">←</span></Link></div>
        </div>
        <aside className={styles.heroCard}><span className={styles.cardLabel}>{t("studioStatusLabel")}</span><strong>{t("studioPreview")}</strong><p>{t("studioNoSave")}</p><div className={styles.progress}><span /></div><small>{t("studioPreview")}</small></aside>
      </section>
      <section className={styles.section}>
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{t("studioPipeline")}</p><h2>{t("studioJourney")}</h2></div><p>{t("studioJourneyDesc")}</p></div>
        <div className={styles.workflow}>{workflow.map(item=><article className={styles.workflowCard} key={item.number}><span className={styles.number}>{item.number}</span><span className={styles.status}>{t(item.status)}</span><h3>{t(item.title)}</h3><p>{t(item.detail)}</p></article>)}</div>
      </section>
      <section className={styles.workspace}>
        <div className={styles.editor}>
          <div className={styles.editorTop}><div><p className={styles.eyebrow}>{t("studioNewContent")}</p><h2>{t("studioEditor")}</h2></div><span className={styles.previewTag}>{t("studioNotConnected")}</span></div>
          <label>{t("studioContentTitle")}<input disabled placeholder={t("studioContentTitle")} /></label>
          <label>{t("studioContentType")}<select disabled defaultValue=""><option value="" disabled>{t("studioChooseType")}</option><option>{t("studioArticle")}</option><option>{t("studioImage")}</option><option>{t("studioVideo")}</option><option>{t("studioGuide")}</option></select></label>
          <label>{t("studioContentBody")}<textarea disabled rows={5} placeholder={t("studioContentBody")} /></label>
          <div className={styles.uploadBox}><span aria-hidden="true">＋</span><strong>{t("studioUpload")}</strong><small>{t("studioUploadDisabled")}</small></div>
          <button className={styles.submit} type="button" disabled>{t("studioSaveDisabled")}</button>
          <p className={styles.notice}>{t("studioNoRealData")}</p>
        </div>
        <aside className={styles.guidelines}><p className={styles.eyebrow}>{t("studioQuality")}</p><h2>{t("studioBeforeSubmit")}</h2><p>{t("studioQualityDesc")}</p><ul>{checklist.map(key=><li key={key}><span aria-hidden="true">✓</span>{t(key)}</li>)}</ul><Link href="/blog">{t("studioSeeBlog")} <span aria-hidden="true">←</span></Link></aside>
      </section>
      <footer className={styles.footer}><strong>MT ARENA</strong><span>{t("studioTagline")}</span><small>{t("studioFooter")}</small></footer>
    </main>
  );
}
