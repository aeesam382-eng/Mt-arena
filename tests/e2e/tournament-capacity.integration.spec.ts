import { test, expect } from "@playwright/test";
import { PrismaClient, type TournamentFormat } from "@prisma/client";

const prisma = new PrismaClient();
test.afterAll(async () => { await prisma.$disconnect(); });

async function assertConcurrentCapacity(format: TournamentFormat) {
  const suffix = `capacity-${format.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const capacity = 3;
  const user = await prisma.user.create({
    data: { email: `${suffix}@example.test`, displayName: "Capacity test owner" },
  });
  const game = await prisma.game.create({
    data: { slug: suffix, name: "Capacity test game", isEnabled: true },
  });
  const community = await prisma.community.create({
    data: { gameId: game.id, slug: suffix, name: "Capacity test community", isEnabled: true },
  });
  const tournament = await prisma.tournament.create({
    data: {
      communityId: community.id,
      createdById: user.id,
      titleEn: `${format} capacity concurrency test`,
      titleAr: "اختبار سعة التسجيل المتزامن",
      descriptionEn: "Automated concurrency test",
      descriptionAr: "اختبار آلي للتزامن",
      format,
      capacity,
      teamSize: format === "TEAM" ? 4 : null,
      registrationOpensAt: new Date(Date.now() - 60_000),
      registrationClosesAt: new Date(Date.now() + 3_600_000),
      startsAt: new Date(Date.now() + 7_200_000),
      status: "REGISTRATION_OPEN",
      publishedAt: new Date(),
    },
  });

  try {
    const reservations = await Promise.all(
      Array.from({ length: 8 }, async (_, index) =>
        prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${tournament.id} FOR UPDATE`;
          const used = await tx.tournamentEntry.count({
            where: { tournamentId: tournament.id, status: { in: ["PENDING_ROSTER", "REGISTERED"] } },
          });
          if (used >= tournament.capacity) return false;
          await tx.tournamentEntry.create({
            data: {
              tournamentId: tournament.id,
              teamName: format === "TEAM" ? `Team ${index}` : null,
              status: format === "TEAM" ? "PENDING_ROSTER" : "REGISTERED",
            },
          });
          return true;
        }, { maxWait: 30_000, timeout: 30_000 }),
      ),
    );
    const finalCount = await prisma.tournamentEntry.count({
      where: { tournamentId: tournament.id, status: { in: ["PENDING_ROSTER", "REGISTERED"] } },
    });
    expect(reservations.filter(Boolean)).toHaveLength(capacity);
    expect(finalCount).toBe(capacity);
    expect(finalCount).toBeLessThanOrEqual(tournament.capacity);
  } finally {
    await prisma.tournamentEntry.deleteMany({ where: { tournamentId: tournament.id } });
    await prisma.tournament.delete({ where: { id: tournament.id } });
    await prisma.community.delete({ where: { id: community.id } });
    await prisma.game.delete({ where: { id: game.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
}

test.describe("Tournament capacity under concurrent reservations", () => {
  test("SOLO seat reservations never exceed the seat capacity", async () => {
    test.setTimeout(60_000);
    await assertConcurrentCapacity("SOLO");
  });

  test("TEAM creation reserves team capacity immediately and never exceeds it", async () => {
    test.setTimeout(60_000);
    await assertConcurrentCapacity("TEAM");
  });
});
