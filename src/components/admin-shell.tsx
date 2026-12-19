import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./admin-shell.module.css";

type AdminSection = "overview" | "tournaments" | "business" | "team";
type Props = { active: AdminSection; eyebrow: string; title: string; description: string; children: ReactNode };
const navigation: { href: string; label: string; key: AdminSection }[] = [
  { href: "/admin", label: "نظرة عامة", key: "overview" },
  { href: "/admin/tournaments", label: "البطولات", key: "tournaments" },
  { href: "/admin/business", label: "الإعلانات وVIP", key: "business" },
  { href: "/admin/team", label: "الفريق والعقود", key: "team" },
];
export function AdminShell({ active, eyebrow, title, description, children }: Props) {
  return <main className={styles.page}>
    <aside className={styles.sidebar}>
      <Link href="/" className={styles.brand} aria-label="العودة إلى MT ARENA"><span className={styles.mark}>M</span><span><strong>MT ARENA</strong><small>OWNER CONTROL CENTER</small></span></Link>
      <div className={styles.ownerLabel}><span /> OWNER WORKSPACE</div>
      <nav className={styles.nav} aria-label="قائمة الإدارة">{navigation.map(item => <Link key={item.key} href={item.href} className={active === item.key ? styles.activeLink : styles.navLink} aria-current={active === item.key ? "page" : undefined}><span className={styles.navDot} aria-hidden="true" />{item.label}</Link>)}</nav>
      <div className={styles.sidebarNote}><strong>وضع المعاينة</strong><p>لا توجد أوامر إدارية أو مالية متصلة بالخادم في هذه المرحلة.</p></div>
      <Link href="/" className={styles.homeLink}>← العودة إلى المنصة</Link>
    </aside>
    <section className={styles.main}>
      <header className={styles.topbar}><div><span className={styles.breadcrumb}>MT ARENA / ADMINISTRATION</span><p>مركز إدارة الأعمال والمنصة</p></div><span className={styles.previewBadge}>DEMO · OWNER VIEW</span></header>
      <div className={styles.content}>
        <div className={styles.pageHeading}><p className={styles.eyebrow}>{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>
        {children}
        <footer className={styles.footer}><strong>MT ARENA</strong><span>OWNER CONTROL CENTER · UI PREVIEW</span><small>البيانات المعروضة توضيحية وليست بيانات تشغيل فعلية.</small></footer>
      </div>
    </section>
  </main>;
}
