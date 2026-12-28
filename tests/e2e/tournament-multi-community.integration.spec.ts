import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
test.afterAll(async () => { await prisma.$disconnect(); });

test("one player can register in two communities and tournaments at the same time", async () => {
  test.setTimeout(60_000);
  const suffix = `multi-community-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const user = await prisma.user.create({
    data: { email: `${suffix}@example.test`, displayName: "Multi-community test player", status: "ACTIVE" },
  });
  const games = await Promise.all([
    prisma.game.create({ data: { slug: `${suffix}-game-a`, name: "Community test game A", isEnabled: true } }),
    prisma.game.create({ data: { slug: `${suffix}-game-b`, name: "Community test game B", isEnabled: true } }),
  ]);
  const communities = await Promise.all(games.map((game, index) =>
    prisma.community.create({
      data: { gameId: game.id, slug: `${suffix}-community-${index}`, name: `Community ${index}`, isEnabled: true },
    }),
  ));
  const tournaments = await Promise.all(communities.map((community, index) =>
    prisma.tournament.create({
      data: {
        communityId: community.id,
        createdById: user.id,
        titleEn: `Concurrent tournament ${index}`,
        titleAr: `بطولة متزامنة ${index}`,
        descriptionEn: "Independent community tournament",
        descriptionAr: "بطولة مجتمع مستقلة",
        format: "SOLO",
        capacity: 8,
        registrationOpensAt: new Date(Date.now() - 60_000),
        registrationClosesAt: new Date(Date.now() + 3_600_000),
        startsAt: new Date(Date.now() + 7_200_000),
        status: "REGISTRATION_OPEN",
        publishedAt: new Date(),
      },
    }),
  ));

  try {
    await Promise.all(communities.map((community, index) =>
      prisma.$transaction(async (tx) => {
        await tx.communityMember.create({
          data: { userId: user.id, communityId: community.id, status: "ACTIVE" },
        });
        await tx.playerGameProfile.create({
          data: {
            userId: user.id,
            communityId: community.id,
            gameSlug: games[index].slug,
            playerId: `${suffix}-player-${index}`,
            isVerified: true,
          },
        });
      }),
    ));

    const registrations = await Promise.all(tournaments.map((tournament) =>
      prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${tournament.id} FOR UPDATE`;
        const entry = await tx.tournamentEntry.create({
          data: { tournamentId: tournament.id, status: "REGISTERED" },
        });
        await tx.tournamentEntryMember.create({
          data: {
            entryId: entry.id,
            tournamentId: tournament.id,
            userId: user.id,
            role: "CAPTAIN",
            status: "ACCEPTED",
            respondedAt: new Date(),
          },
        });
        return entry.id;
      }),
    ));

    expect(registrations).toHaveLength(2);
    const memberships = await prisma.tournamentEntryMember.findMany({
      where: { userId: user.id, tournamentId: { in: tournaments.map((item) => item.id) } },
      select: { entry: { select: { tournament: { select: { communityId: true } } } } },
    });
    expect(memberships).toHaveLength(2);
    expect(new Set(memberships.map((item) => item.entry.tournament.communityId)).size).toBe(2);
  } finally {
    await prisma.tournamentEntryMember.deleteMany({ where: { userId: user.id, tournamentId: { in: tournaments.map((item) => item.id) } } });
    await prisma.tournamentEntry.deleteMany({ where: { tournamentId: { in: tournaments.map((item) => item.id) } } });
    await prisma.tournament.deleteMany({ where: { id: { in: tournaments.map((item) => item.id) } } });
    await prisma.playerGameProfile.deleteMany({ where: { userId: user.id } });
    await prisma.communityMember.deleteMany({ where: { userId: user.id } });
    await prisma.community.deleteMany({ where: { id: { in: communities.map((item) => item.id) } } });
    await prisma.game.deleteMany({ where: { id: { in: games.map((item) => item.id) } } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});
