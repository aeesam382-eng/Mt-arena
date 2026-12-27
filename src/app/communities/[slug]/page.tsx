import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { COMMUNITY_ORDER, COMMUNITY_VISUALS, type CommunitySlug } from "@/lib/communities/registry";
import JoinForm from "./join-form";
import styles from "./community.module.css";
import { getCommunityMetrics } from "@/lib/community-metrics";
import { cookies } from "next/headers";
import { isLanguage, type Language } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

const worldFeatures = ["Tasks", "Tournaments", "Teams", "Leaderboards", "Store", "Coach", "Support", "Referrals"] as const;

const pageCopy: Record<Language, {
  gameWorld: string;
  independentCommunity: string;
  communityActivity: string;
  communityFeaturesPreview: string;
}> = {
  en: {
    gameWorld: "GAME WORLD",
    independentCommunity: "INDEPENDENT COMMUNITY",
    communityActivity: "Community activity",
    communityFeaturesPreview: "Community features preview",
  },
  ar: {
    gameWorld: "عالم اللعبة",
    independentCommunity: "مجتمع مستقل",
    communityActivity: "نشاط المجتمع",
    communityFeaturesPreview: "معاينة ميزات المجتمع",
  },
  hi: {
    gameWorld: "गेम वर्ल्ड",
    independentCommunity: "स्वतंत्र समुदाय",
    communityActivity: "समुदाय की गतिविधि",
    communityFeaturesPreview: "समुदाय की सुविधाओं का पूर्वावलोकन",
  },
  pt: {
    gameWorld: "MUNDO DO JOGO",
    independentCommunity: "COMUNIDADE INDEPENDENTE",
    communityActivity: "Atividade da comunidade",
    communityFeaturesPreview: "Pré-visualização dos recursos da comunidade",
  },
  de: {
    gameWorld: "SPIELWELT",
    independentCommunity: "UNABHÄNGIGE COMMUNITY",
    communityActivity: "Community-Aktivität",
    communityFeaturesPreview: "Vorschau der Community-Funktionen",
  },
};

export const dynamic = "force-dynamic";

export default async function CommunityPage({ params }: { params: { slug: string } }) {
  if (!COMMUNITY_ORDER.includes(params.slug as CommunitySlug)) notFound();

  const [user, community] = await Promise.all([
    getCurrentUser(),
    prisma.community.findFirst({
      where: { slug: params.slug },
      select: {
        id: true, slug: true, name: true, isEnabled: true, isRegistrationOpen: true,
        game: { select: { slug: true, isEnabled: true } },
      },
    }),
  ]);
  if (!community) notFound();
  const cookieLanguage = cookies().get("mtarena_language")?.value;
  const preferredLanguage: unknown = user?.preferredLanguage;
  const language: Language = isLanguage(preferredLanguage) ? preferredLanguage : isLanguage(cookieLanguage) ? cookieLanguage : "en";
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const copy = pageCopy[language];

  const [membership, profile] = user ? await Promise.all([
    prisma.communityMember.findUnique({
      where: { userId_communityId: { userId: user.id, communityId: community.id } },
      select: { status: true },
    }),
    prisma.playerGameProfile.findUnique({
      where: { userId_communityId: { userId: user.id, communityId: community.id } },
      select: { id: true },
    }),
  ]) : [null, null];

  const metrics = await getCommunityMetrics(community.id);
  const active = community.isEnabled && community.game.isEnabled;
  const visual = COMMUNITY_VISUALS[community.slug as CommunitySlug];

  return (
    <main className={styles.page} lang={language} dir={language === "ar" ? "rtl" : "ltr"} data-community-id={community.id} data-community-status={active ? "active" : "closed"}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>{t("communityBack")}</Link>
        <span className={styles.brand}>MT ARENA / {copy.gameWorld} {visual.mark}</span>
      </header>
      <section className={styles.hero}>
        <small>{copy.independentCommunity} · MT ARENA</small>
        <h1>{community.name}</h1>
        {active ? (
          <>
            <p>{t("communityIntro")}</p>
            <span className={styles.status}>{t("communityActive")}</span>
            <span className={community.isRegistrationOpen ? styles.registrationOpen : styles.registrationClosed}>
              {community.isRegistrationOpen ? t("registrationOpen") : t("registrationClosed")}
            </span>
          </>
        ) : (
          <>
            <p>{t("communityClosedText")}</p>
            <span className={styles.closed}>{t("communityClosedText")}</span>
          </>
        )}
      </section>
      {active && <section className={styles.activity} aria-label={copy.communityActivity}>
<div><small>{t("communityMembers")}</small><strong>{metrics.members.toLocaleString(language)}</strong></div>
<div><small>{t("activeToday")}</small><strong>{metrics.activeToday.toLocaleString(language)}</strong></div>
<div><small>{t("activeWeek")}</small><strong>{metrics.activeWeek.toLocaleString(language)}</strong></div>
</section>}
      {active && (
        <>
          <JoinForm slug={community.slug} isRegistrationOpen={community.isRegistrationOpen} isLoggedIn={Boolean(user)} membershipStatus={membership?.status ?? null} language={language} />
          {membership?.status === "ACTIVE" && profile && (
            <p className={styles.profileLink}><Link href={`/communities/${community.slug}/player`}>{t("communityProfile")} ↗</Link></p>
          )}
          <section className={styles.features} aria-label={copy.communityFeaturesPreview}>
            {worldFeatures.map((feature, index) => (
              <article className={styles.feature} key={feature}>
                <small>0{index + 1} / {t("worldFeature")}</small>
                <h2>{t(`feature${feature}` as Parameters<typeof uiCopy>[1])}</h2>
                
                <span>{t("comingSoon")}</span>
              </article>
            ))}
          </section>
        </>
      )}
      <footer className={styles.footer}><Link href="/">{t("communityProfileReturn")}</Link></footer>
    </main>
  );
}
