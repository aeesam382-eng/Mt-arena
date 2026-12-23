import { AdminShell } from "@/components/admin-shell";
import styles from "../admin.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";

export default async function TeamAdminPage() {
  const language = await getRequestLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const roles = [
    { role: "adminRoleOwner", access: "ownerRole", finance: "yes" },
    { role: "adminRoleAdmin", access: "delegated", finance: "noDefault" },
    { role: "adminRoleModerator", access: "moderation", finance: "no" },
    { role: "adminRoleSupport", access: "support", finance: "no" },
  ] as const;
  return <AdminShell active="team" eyebrow={t("teamEyebrow")} title={t("teamTitle")} description={t("teamDesc")}>
    <section className={styles.ownerNotice}><span className={styles.lock}>{t("financialPrivacy")}</span><div><h2>{t("financialHidden")}</h2><p>{t("financialHiddenText")}</p></div></section>
    <section className={styles.panel}><div className={styles.sectionTitle}><div><p className={styles.eyebrow}>{t("roleMatrix")}</p><h2>{t("roleMatrixTitle")}</h2></div><span className={styles.sample}>{t("designExample")}</span></div><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{t("role")}</th><th>{t("accessScope")}</th><th>{t("financeAccess")}</th></tr></thead><tbody>{roles.map(item => <tr key={item.role}><td><strong>{t(item.role as Parameters<typeof uiCopy>[1])}</strong></td><td>{t(item.access)}</td><td>{t(item.finance)}</td></tr>)}</tbody></table></div></section>
    <section className={styles.twoCols}><article className={styles.panel}><p className={styles.eyebrow}>{t("staffOps")}</p><h2>{t("attendanceTasks")}</h2><ul>{["staffRule1","staffRule2","staffRule3","staffRule4"].map(key => <li key={key}>{t(key as Parameters<typeof uiCopy>[1])}</li>)}</ul></article><article className={styles.panel}><p className={styles.eyebrow}>{t("legalCenter")}</p><h2>{t("contractsComp")}</h2><ul>{["contractRule1","contractRule2","contractRule3","contractRule4"].map(key => <li key={key}>{t(key as Parameters<typeof uiCopy>[1])}</li>)}</ul></article></section>
    <p className={styles.disclaimer}>{t("teamDisclaimer")}</p>
  </AdminShell>;
}
