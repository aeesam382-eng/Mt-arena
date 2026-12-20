import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import ArenaHome from "@/components/arena-home";
export const dynamic = "force-dynamic";
export default async function HomePage() {
  const [user, games] = await Promise.all([
    getCurrentUser(),
    prisma.game.findMany({
      where: { slug: { in: ["pubg-mobile", "free-fire", "call-of-duty-mobile", "roblox", "fortnite"] } },
      select: { slug: true, isEnabled: true },
    }),
  ]);
  const enabledGameSlugs = games.filter((game) => game.isEnabled).map((game) => game.slug);
  return <ArenaHome displayName={user?.displayName ?? null} enabledGameSlugs={enabledGameSlugs} />;
}
