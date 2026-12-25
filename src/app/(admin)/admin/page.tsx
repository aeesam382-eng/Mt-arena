import Link from "next/link";
import { AdminShell } from "@/components/admin-shell";
import styles from "./admin.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";

export default async function AdminOverviewPage() {
  const language = await getRequestLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const indicators = [
    ["adminMembers", "—", "adminNoLiveData"],
    ["adminActiveTournaments", "—", "adminAfterTournament"],
    ["adminCampaigns", "—", "adminNoCampaigns"],
    ["adminStaffRequests", "—", "adminNoRequests"],
  ] as const;
  const modules = [
    { href: "/admin/tournaments", code: "01", title: "adminTournaments", body: "tournamentDesc" },
    { href: "/admin/business", code: "02", title: "adminBusiness", body: "businessDesc" },
    { href: "/admin/team", code: "03", title: "adminTeam", body: "teamDesc" },
  ] as const;
  return <div className={styles.adminPage}><AdminShell active="overview" eyebrow={t("adminOverviewEyebrow")} title={t("adminOverviewTitle")} description={t("adminOverviewDesc")}>
    <section className={styles.metrics}>{indicators.map(([label, value, note]) => <article className={styles.metric} key={label}><span>{t(label)}</span><strong>{value}</strong><small>{t(note)}</small></article>)}</section>
    <section className={styles.section}><div className={styles.sectionTitle}><div><p className={styles.eyebrow}>{t("adminControlModules")}</p><h2>{t("adminModules")}</h2></div><span className={styles.sample}>{t("adminPreviewDesign")}</span></div>
      <div className={styles.modules}>{modules.map(item => <Link className={styles.module} href={item.href} key={item.code}><div className={styles.moduleTop}><span>{item.code}</span><span className={styles.moduleStatus}>{t("adminPreviewDesign")}</span></div><h3>{t(item.title)}</h3><p>{t(item.body)}</p><span className={styles.open}>{t("adminOpen")} ←</span></Link>)}</div>
    </section>
    <section className={styles.ownerNotice}><span className={styles.lock}>{t("adminOwnerOnly")}</span><div><h2>{t("adminFinancePrivacy")}</h2><p>{t("adminFinancePrivacyText")}</p></div></section>
    <section className={styles.roadmap}><p className={styles.eyebrow}>{t("adminSafeRollout")}</p><h2>{t("adminNoActivation")}</h2><p>{t("adminActivationDesc")}</p></section>
  </AdminShell></div>;
}
