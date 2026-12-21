import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import ArenaHome from "@/components/arena-home";
import { COMMUNITY_ORDER } from "@/lib/communities/registry";
import { getLobbyMetrics } from "@/lib/community-metrics";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const communities = await prisma.community.findMany({
    where: { slug: { in: [...COMMUNITY_ORDER] } },
    select: {
      id: true, slug: true, name: true, isEnabled: true, isRegistrationOpen: true,
      game: { select: { slug: true, isEnabled: true } },
    },
  });
  const metrics = await getLobbyMetrics();
  const [memberships, profiles] = user ? await Promise.all([
    prisma.communityMember.findMany({
      where: { userId: user.id },
      select: { communityId: true, status: true },
    }),
    prisma.playerGameProfile.findMany({
      where: { userId: user.id },
      select: { communityId: true },
    }),
  ]) : [[], []];
  const membershipByCommunity = new Map(memberships.map((item) => [item.communityId, item.status]));
  const profileCommunityIds = new Set(profiles.map((item) => item.communityId));

  return (
    <ArenaHome
      metrics={metrics}
      displayName={user?.displayName ?? null}
      communities={communities.map((community) => ({
        id: community.id,
        slug: community.slug,
        name: community.name,
        isEnabled: community.isEnabled,
        gameEnabled: community.game.isEnabled,
        isRegistrationOpen: community.isRegistrationOpen,
        membershipStatus: membershipByCommunity.get(community.id) ?? null,
        hasPlayerProfile: profileCommunityIds.has(community.id),
      }))}
    />
  );
}
