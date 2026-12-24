import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import PlayerProfileEditor from "./player-profile-editor";
import { COMMUNITY_ORDER, type CommunitySlug } from "@/lib/communities/registry";
import styles from "./player.module.css";
import { cookies } from "next/headers";
import { isLanguage } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage({ params }: { params: { slug: string } }) {
  if (!COMMUNITY_ORDER.includes(params.slug as CommunitySlug)) notFound();

  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const community = await prisma.community.findFirst({
    where: { slug: params.slug, isEnabled: true, game: { isEnabled: true } },
    select: {
      id: true,
      slug: true,
      name: true,
      game: { select: { name: true } },
    },
  });
  if (!community) notFound();
  const cookieLanguage = cookies().get("mtarena_language")?.value;
  const language = isLanguage(user.preferredLanguage) ? user.preferredLanguage : isLanguage(cookieLanguage) ? cookieLanguage : "en";
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);

  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId: user.id, communityId: community.id } },
    select: { status: true, joinedAt: true },
  });
  if (membership?.status !== "ACTIVE") notFound();

  const profile = await prisma.playerGameProfile.findUnique({
    where: { userId_communityId: { userId: user.id, communityId: community.id } },
    select: {
      playerId: true,
      inGameName: true,
      isVerified: true,
      avatarUrl: true,
    },
  });
  if (!profile) notFound();

  const avatarEndpoint = `/api/communities/${encodeURIComponent(community.slug)}/player/avatar`;

  return (
    <main className={styles.page} lang={language} dir={language === "ar" ? "rtl" : "ltr"}>
      <header className={styles.header}>
        <Link href={`/communities/${community.slug}`}>{t("playerReturnCommunity")}</Link>
        <span>MT ARENA / {t("playerId")}</span>
      </header>

      <section className={styles.card}>
        <div className={styles.identity}>
          <div className={styles.avatar}>
            {profile.avatarUrl ? (
              // The private image is streamed through the authenticated, no-store API route.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarEndpoint} alt={t("avatar")} />
            ) : (
              <span aria-hidden="true">{user.displayName.trim().charAt(0).toUpperCase() || "P"}</span>
            )}
          </div>
          <div className={styles.identityText}>
            <small>{t("playerProfileEyebrow")}</small>
            <h1>{user.displayName}</h1>
            <p>{community.name} · {community.game.name}</p>
          </div>
        </div>

        <div className={styles.details}>
          <div><span>{t("playerId")}</span><strong dir="ltr">{profile.playerId}</strong></div>
          <div><span>{t("inGameName")}</span><strong>{profile.inGameName || t("notAdded")}</strong></div>
          <div>
            <span>{t("verificationStatus")}</span>
            <strong className={profile.isVerified ? styles.verified : styles.unverified}>
              {profile.isVerified ? t("verified") : t("unverified")}
            </strong>
          </div>
          <div>
            <span>{t("joinedAt")}</span>
            <strong>{new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(membership.joinedAt)}</strong>
          </div>
        </div>

        <PlayerProfileEditor
          language={language}
          communitySlug={community.slug}
          initialInGameName={profile.inGameName ?? ""}
          hasAvatar={Boolean(profile.avatarUrl)}
        />
      </section>

      <footer><Link href="/">{t("backLobby")}</Link></footer>
    </main>
  );
}
