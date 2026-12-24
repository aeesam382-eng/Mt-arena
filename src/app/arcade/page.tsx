import Link from "next/link";
import styles from "./arcade.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";

export default async function ArcadePage() {
  const language = await getRequestLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);

  const games = [
    ["01", "NEON STRIKE", "arcadeGame1"],
    ["02", "SORT ARENA", "arcadeGame2"],
    ["03", "NEON RUN", "arcadeGame3"],
  ] as const;

  return (
    <main
      className={styles.page}
      lang={language}
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <header className={styles.header}>
        <Link href="/" className={styles.back}>
          {language === "ar" ? "→" : "←"} {t("arcadeBack")}
        </Link>
        <span>MT ARENA</span>
      </header>

      <section className={styles.hero}>
        <small>{t("arcadeEyebrow")}</small>
        <h1>{t("arcadeTitle")}</h1>
        <p>{t("arcadeDesc")}</p>
        <span className={styles.notice}>
          {t("arcadeNotice")}
        </span>
      </section>

      <section
        className={styles.games}
        aria-label={t("arcadeEyebrow")}
      >
        {games.map(([number, name, description]) => (
          <article className={styles.game} key={name}>
            <small>{number}</small>
            <h2>{name}</h2>
            <p>{t(description)}</p>
            <b>{t("arcadeComing")}</b>
          </article>
        ))}
      </section>

      <footer className={styles.footer}>
        <Link href="/">{t("arcadeFooter")}</Link>
      </footer>
    </main>
  );
}