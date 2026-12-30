import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./admin-shell.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";
import { requireCurrentPlatformOwner } from "@/lib/rewards/payout-authorization";

type AdminSection = "overview" | "tournaments" | "business" | "team";
type Props = { active: AdminSection; eyebrow: string; title: string; description: string; children: ReactNode };
const navigation: { href: string; label: string; key: AdminSection }[] = [
  { href: "/admin", label: "adminOverview", key: "overview" },
  { href: "/admin/tournaments", label: "adminTournaments", key: "tournaments" },
  { href: "/admin/business", label: "adminBusiness", key: "business" },
  { href: "/admin/team", label: "adminTeam", key: "team" },
];
export async function AdminShell({ active, eyebrow, title, description, children }: Props) {
  const language = await getRequestLanguage();
  let isPlatformOwner = false;
  try {
    await requireCurrentPlatformOwner();
    isPlatformOwner = true;
  } catch {
    // Keep payout navigation hidden when ownership cannot be verified.
  }
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  return <main className={styles.page}>
    <aside className={styles.sidebar}>
      <Link href="/" className={styles.brand} aria-label={t("adminBackToArena")}><span><strong>MT ARENA</strong><small>{t("adminFooterLabel")}</small></span></Link>
      <div className={styles.ownerLabel}><span /> {t("adminWorkspaceLabel")}</div>
      <nav className={styles.nav} aria-label={t("adminNavigationLabel")}>{navigation.map(item => <Link key={item.key} href={item.href} className={active === item.key ? styles.activeLink : styles.navLink} aria-current={active === item.key ? "page" : undefined}><span className={styles.navDot} aria-hidden="true" />{t(item.label as Parameters<typeof uiCopy>[1])}</Link>)}
        {isPlatformOwner ? <Link href="/admin/payouts" className={styles.navLink}>
          <span className={styles.navDot} aria-hidden="true" />
          {language === "ar" ? "إدارة الصرف" : "Payout management"}
        </Link> : null}
      </nav>
      <div className={styles.sidebarNote}><strong>{t("adminPreview")}</strong><p>{t("adminNoActions")}</p></div>
      <Link href="/" className={styles.homeLink}>← {t("adminBackToArena")}</Link>
    </aside>
    <section className={styles.main}>
      <header className={styles.topbar}><div><span className={styles.breadcrumb}>MT ARENA / ADMINISTRATION</span><p>{t("adminTopTitle")}</p></div><span className={styles.previewBadge}>{t("adminDemo")}</span></header>
      <div className={styles.content}>
        <div className={styles.pageHeading}><p className={styles.eyebrow}>{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>
        {children}
        <footer className={styles.footer}><strong>MT ARENA</strong><span>{t("adminFooterLabel")}</span><small>{t("adminFooter")}</small></footer>
      </div>
    </section>
  </main>;
}
