import Link from "next/link";
import type { ReactNode } from "react";
import MemberNavigation from "@/components/member-navigation";
import styles from "./mt-id-shell.module.css";

type Props = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  memberNavigation?: boolean;
};

export function MtIdShell({ eyebrow, title, description, children, memberNavigation = false }: Props) {
  return (
    <main className={styles.page}>
      <div className={styles.glow} aria-hidden="true" />
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="العودة إلى MT ARENA">
          <span className={styles.mark} aria-hidden="true">M</span>
          <span><strong>MT ARENA</strong><small>PLAY • COMPETE • EARN</small></span>
        </Link>
        <Link className={styles.back} href="/">العودة للرئيسية</Link>
      </header>

      {memberNavigation ? <MemberNavigation /> : null}

      <section className={styles.content}>
        <div className={styles.intro}>
          <span className={styles.eyebrow}>{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className={styles.panel}>{children}</div>
        <footer className={styles.footer}>
          <span>MT ID</span>
          <span>حساب واحد، عوالم ألعاب متعددة.</span>
        </footer>
      </section>
    </main>
  );
}
