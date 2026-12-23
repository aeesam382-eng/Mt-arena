import { AdminShell } from "@/components/admin-shell";
import styles from "../admin.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";

export default async function BusinessAdminPage() {
  const language = await getRequestLanguage();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const offers = [
    { code: "AD", title: "adSpaces", description: "adSpacesDesc" },
    { code: "SP", title: "sponsorships", description: "sponsorshipsDesc" },
    { code: "VIP", title: "vipLive", description: "vipLiveDesc" },
    { code: "CR", title: "creatorPromotion", description: "creatorPromotionDesc" },
  ] as const;
  return <AdminShell active="business" eyebrow={t("businessEyebrow")} title={t("businessTitle")} description={t("businessDesc")}>
    <section className={styles.ownerNotice}><span className={styles.lock}>{t("ownerFinance")}</span><div><h2>{t("ownerFinanceTitle")}</h2><p>{t("ownerFinanceText")}</p></div></section>
    <div className={styles.offerGrid}>{offers.map(offer => <article className={styles.offer} key={offer.code}><div className={styles.offerTop}><span>{offer.code}</span><small>{t("notConnected")}</small></div><h2>{t(offer.title)}</h2><p>{t(offer.description)}</p><span className={styles.disabledAction}>{t("configureDisabled")}</span></article>)}</div>
    <section className={styles.twoCols}><article className={styles.panel}><p className={styles.eyebrow}>{t("adPolicy")}</p><h2>{t("adRules")}</h2><ul>{["adRule1","adRule2","adRule3","adRule4"].map(key => <li key={key}>{t(key as Parameters<typeof uiCopy>[1])}</li>)}</ul></article><article className={styles.panel}><p className={styles.eyebrow}>{t("adminOwnerChannelsHeading")}</p><h2>{t("channelSeparation")}</h2><p>{t("channelSeparationText")}</p><span className={styles.note}>{t("ownerNotCampaign")}</span></article></section>
  </AdminShell>;
}
