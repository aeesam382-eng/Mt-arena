import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./mt-id-shell.module.css";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { cookies } from "next/headers";
import { isLanguage } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

type Props = { eyebrow: string; title: string; description: string; children: ReactNode };

export function MtIdShell({ eyebrow, title, description, children }: Props) {
  const raw = cookies().get("mtarena_language")?.value;
  const language = isLanguage(raw) ? raw : "en";
  return (
    <main className={styles.page} lang={language} dir={language === "ar" ? "rtl" : "ltr"}>
      <div className={styles.glow} aria-hidden="true" />
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="MT ARENA">
          <span className={styles.mark} aria-hidden="true">M</span>
          <span><strong>MT ARENA</strong><small>PLAY • COMPETE • EARN</small></span>
        </Link>
        <LanguageSwitcher />
        <Link className={styles.back} href="/">{uiCopy(language, "backHome")}</Link>
      </header>
      <section className={styles.content}>
        <div className={styles.intro}>
          <span className={styles.eyebrow}>{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className={styles.panel}>{children}</div>
        <footer className={styles.footer}><span>MT ID</span><span>{uiCopy(language, "oneAccount")}</span></footer>
      </section>
    </main>
  );
}
