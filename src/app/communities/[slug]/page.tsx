import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { COMMUNITY_ORDER, COMMUNITY_VISUALS, type CommunitySlug } from "@/lib/communities/registry";
import JoinForm from "./join-form";
import styles from "./community.module.css";
import { getCommunityMetrics } from "@/lib/community-metrics";

const worldFeatures = [
  ["TASKS", "Daily and weekly community activities."],
  ["TOURNAMENTS", "Community competitions and event schedules."],
  ["TEAMS", "Squads, teams and player connections."],
  ["LEADERBOARDS", "Community-specific rankings."],
  ["PLAYER STORE", "Community cosmetics and identity items."],
  ["MT COACH", "Guidance and player learning tools."],
  ["SUPPORT", "Help and community assistance."],
  ["REFERRALS", "Invite friends into this world."],
] as const;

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
    <main className={styles.page} data-community-id={community.id} data-community-status={active ? "active" : "closed"}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>← Back to lobby</Link>
        <span className={styles.brand}>MT ARENA / GAME WORLD {visual.mark}</span>
      </header>
      <section className={styles.hero}>
        <small>INDEPENDENT COMMUNITY · MT ARENA</small>
        <h1>{community.name}</h1>
        {active ? (
          <>
            <p>Your dedicated {community.name} world. Community features are introduced gradually and remain separated by game community.</p>
            <span className={styles.status}>COMMUNITY ACTIVE</span>
            <span className={community.isRegistrationOpen ? styles.registrationOpen : styles.registrationClosed}>
              {community.isRegistrationOpen ? "REGISTRATION OPEN" : "REGISTRATION CLOSED"}
            </span>
          </>
        ) : (
          <>
            <p>This community is temporarily closed. Its page remains available while access is paused.</p>
            <span className={styles.closed}>COMMUNITY TEMPORARILY CLOSED</span>
          </>
        )}
      </section>
      {active && <section className={styles.activity} aria-label="Community activity">
<div><small>COMMUNITY MEMBERS</small><strong>{metrics.members.toLocaleString()}</strong></div>
<div><small>ACTIVE TODAY</small><strong>{metrics.activeToday.toLocaleString()}</strong></div>
<div><small>ACTIVE 7 DAYS</small><strong>{metrics.activeWeek.toLocaleString()}</strong></div>
</section>}
      {active && (
        <>
          <JoinForm slug={community.slug} isRegistrationOpen={community.isRegistrationOpen} isLoggedIn={Boolean(user)} membershipStatus={membership?.status ?? null} />
          {membership?.status === "ACTIVE" && profile && (
            <p className={styles.profileLink}><Link href={`/communities/${community.slug}/player`}>Open your player profile ↗</Link></p>
          )}
          <section className={styles.features} aria-label="Community features preview">
            {worldFeatures.map(([title, description], index) => (
              <article className={styles.feature} key={title}>
                <small>0{index + 1} / WORLD FEATURE</small>
                <h2>{title}</h2>
                <p>{description}</p>
                <span>COMING SOON</span>
              </article>
            ))}
          </section>
        </>
      )}
      <footer className={styles.footer}><Link href="/">Return to MT ARENA lobby</Link></footer>
    </main>
  );
}
