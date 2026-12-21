import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import PlayerProfileEditor from "./player-profile-editor";
import { COMMUNITY_ORDER, type CommunitySlug } from "@/lib/communities/registry";
import styles from "./player.module.css";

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
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href={`/communities/${community.slug}`}>← العودة إلى المجتمع</Link>
        <span>MT ARENA / PLAYER ID</span>
      </header>

      <section className={styles.card}>
        <div className={styles.identity}>
          <div className={styles.avatar}>
            {profile.avatarUrl ? (
              // The private image is streamed through the authenticated, no-store API route.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarEndpoint} alt="الصورة الشخصية للاعب" />
            ) : (
              <span aria-hidden="true">{user.displayName.trim().charAt(0).toUpperCase() || "P"}</span>
            )}
          </div>
          <div className={styles.identityText}>
            <small>COMMUNITY PLAYER PROFILE</small>
            <h1>{user.displayName}</h1>
            <p>{community.name} · {community.game.name}</p>
          </div>
        </div>

        <div className={styles.details}>
          <div><span>معرّف اللاعب</span><strong dir="ltr">{profile.playerId}</strong></div>
          <div><span>اسم اللاعب داخل اللعبة</span><strong>{profile.inGameName || "لم يضف بعد"}</strong></div>
          <div>
            <span>حالة التوثيق</span>
            <strong className={profile.isVerified ? styles.verified : styles.unverified}>
              {profile.isVerified ? "موثّق" : "غير موثّق"}
            </strong>
          </div>
          <div>
            <span>تاريخ الانضمام</span>
            <strong>{new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(membership.joinedAt)}</strong>
          </div>
        </div>

        <PlayerProfileEditor
          communitySlug={community.slug}
          initialInGameName={profile.inGameName ?? ""}
          hasAvatar={Boolean(profile.avatarUrl)}
        />
      </section>

      <footer><Link href="/">العودة إلى الردهة الرئيسية</Link></footer>
    </main>
  );
}
