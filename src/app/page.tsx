import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import ArenaHome from "@/components/arena-home";
import { COMMUNITY_ORDER } from "@/lib/communities/registry";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [user, communities] = await Promise.all([
    getCurrentUser(),
    prisma.community.findMany({
      where: { slug: { in: [...COMMUNITY_ORDER] } },
      select: {
        id: true,
        slug: true,
        name: true,
        isEnabled: true,
        game: { select: { slug: true, isEnabled: true } },
      },
    }),
  ]);

  return (
    <ArenaHome
      displayName={user?.displayName ?? null}
      communities={communities.map((community) => ({
        id: community.id,
        slug: community.slug,
        name: community.name,
        isEnabled: community.isEnabled,
        gameEnabled: community.game.isEnabled,
      }))}
    />
  );
}
