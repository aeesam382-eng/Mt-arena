import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import LogoutButton from "@/components/logout-button";
import { MtIdShell } from "@/components/mt-id-shell";
import styles from "../register/account.module.css";
import { COMMUNITY_ORDER } from "@/lib/communities/registry";
import PresenceVisibilityControl from "@/components/presence-visibility-control";
import { uiCopy } from "@/lib/ui-copy";
import { isLanguage } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const language = isLanguage(user.preferredLanguage) ? user.preferredLanguage : "en";
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);

  const [memberships, communities] = await Promise.all([
    prisma.communityMember.findMany({
      where: { userId: user.id },
      select: {
        status: true,
        community: {
          select: { slug: true, name: true, isEnabled: true, game: { select: { isEnabled: true } } },
        },
      },
    }),
    prisma.community.findMany({
      where: { slug: { in: [...COMMUNITY_ORDER] } },
      select: { id: true, slug: true, name: true, isEnabled: true, game: { select: { isEnabled: true } } },
    }),
  ]);
  const profileRows = await prisma.playerGameProfile.findMany({
    where: { userId: user.id },
    select: { communityId: true },
  });
  const profileIds = new Set(profileRows.map((item) => item.communityId));
  const membershipBySlug = new Map(memberships.map((item) => [item.community.slug, item.status]));

  const profileItems = [
    { id: "email", label: t("emailLabel"), value: user.email },
    { id: "phone", label: t("phoneLabel"), value: user.phone },
    { id: "country", label: t("countryLabel"), value: user.countryCode },
    { id: "accountStatus", label: t("accountStatusLabel"), value: t("activeAccount") },
  ];

  return (
    <MtIdShell eyebrow={t("dashboardEyebrow")} title={t("dashboardTitle")} description={t("dashboardDescription")}>
      <div className={styles.profileHead}>
        <div className={styles.avatar} aria-hidden="true">{user.displayName.trim().charAt(0).toUpperCase()}</div>
        <div><strong>{user.displayName}</strong><span>{t("memberTag")}</span></div>
      </div>
      <div className={styles.profileGrid}>
        {profileItems.map(({ id, label, value }) => <div className={styles.profileItem} key={id}>
          <span>{label}</span><strong dir={id === "phone" ? "ltr" : undefined} style={id === "phone" ? { textAlign: "left", unicodeBidi: "isolate", direction: "ltr" } : undefined}>{value || "—"}</strong>
        </div>)}
      </div>
      <PresenceVisibilityControl initialHidden={user.hidePresence} />
      <section className={styles.communityAccounts}>
        <h2>{t("gameWorlds")}</h2>
        <p>{t("noAutoJoin")}</p>
        <div className={styles.communityAccountList}>
          {communities.map((community) => {
            const status = membershipBySlug.get(community.slug) ?? null;
            const active = community.isEnabled && community.game.isEnabled;
            return <article className={styles.communityAccount} key={community.id}>
              <div><strong>{community.name}</strong><span>{status === "ACTIVE" ? t("activeMember") : status === "PENDING" ? t("waitlisted") : active ? t("notJoined") : t("communityUnavailable")}</span></div>
              <Link href={status === "ACTIVE" && profileIds.has(community.id) ? `/communities/${community.slug}/player` : `/communities/${community.slug}`}>
                {status === "ACTIVE" && profileIds.has(community.id) ? t("playerProfile") : t("openCommunity")} ↗
              </Link>
            </article>;
          })}
        </div>
      </section>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 22 }}>
        <Link className={styles.link} href="/">{t("backLobby")}</Link><LogoutButton />
      </div>
    </MtIdShell>
  );
}
