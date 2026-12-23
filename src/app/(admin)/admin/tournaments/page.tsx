import { AdminShell } from "@/components/admin-shell";
import styles from "../admin.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";

export default async function TournamentAdminPage() {
  const language = await getRequestLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const rows = [
    { name: "tournamentName", state: "tournamentDraft", stateClass: "draft" },
    { name: "tournamentName", state: "tournamentScheduled", stateClass: "scheduled" },
    { name: "tournamentName", state: "tournamentPending", stateClass: "pending" },
  ] as const;
  return <AdminShell active="tournaments" eyebrow={t("tournamentEyebrow")} title={t("tournamentTitle")} description={t("tournamentDesc")}>
    <section className={styles.toolbar}><div><strong>{t("tournamentList")}</strong><small>{t("tournamentSamples")}</small></div><span className={styles.disabledAction}>{t("tournamentCreate")}</span></section>
    <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{t("tournamentName")}</th><th>{t("tournamentCommunity")}</th><th>{t("tournamentStatus")}</th><th>{t("tournamentPlayers")}</th><th>{t("tournamentDate")}</th></tr></thead><tbody>{rows.map((row, index) => <tr key={index}><td><strong>{t(row.name)}</strong></td><td>{t("tournamentExample")}</td><td><span className={`${styles.state} ${styles[row.stateClass]}`}>{t(row.state)}</span></td><td>—</td><td>{t("tournamentUnspecified")}</td></tr>)}</tbody></table></div>
    <section className={styles.twoCols}><article className={styles.panel}><p className={styles.eyebrow}>{t("tournamentChecklist")}</p><h2>{t("beforeRegistration")}</h2><ul>{["tournamentRule1","tournamentRule2","tournamentRule3","tournamentRule4"].map(key => <li key={key}>{t(key as Parameters<typeof uiCopy>[1])}</li>)}</ul></article><article className={styles.panel}><p className={styles.eyebrow}>{t("fairPlay")}</p><h2>{t("fairCompetition")}</h2><p>{t("fairText")}</p><span className={styles.note}>{t("disabledUntil")}</span></article></section>
  </AdminShell>;
}
