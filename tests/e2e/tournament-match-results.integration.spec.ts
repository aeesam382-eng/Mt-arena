import { randomUUID } from "node:crypto";
import { PrismaClient, type TournamentFormat } from "@prisma/client";
import { expect, test } from "@playwright/test";
import {
  approveTournamentMatchResult,
  startTournamentMatch,
  submitTournamentMatchResult,
} from "../../src/lib/tournaments/match-results-service";

const databaseUrl = process.env.DATABASE_URL;
const hasIsolatedCiDatabase = (() => {
  if (process.env.CI !== "true" || !databaseUrl) return false;
  try {
    const parsed = new URL(databaseUrl);
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname) &&
      parsed.pathname === "/mt_arena_ci";
  } catch {
    return false;
  }
})();

test.skip(!hasIsolatedCiDatabase, "Requires CI=true and the isolated local mt_arena_ci database.");

const prisma = hasIsolatedCiDatabase ? new PrismaClient() : null;

test.afterAll(async () => {
  await prisma?.$disconnect();
});

type Fixture = {
  tournamentId: string;
  creatorId: string;
  gameId: string;
  communityId: string;
  bracketId: string;
  matchId: string;
  nextMatchId: string | null;
  entryAId: string;
  entryBId: string;
  untouchedEntryId: string | null;
  actorUserId: string;
};

function db(): PrismaClient {
  if (!prisma) throw new Error("The isolated local mt_arena_ci database is required.");
  return prisma;
}

async function findOrCreateCiPlatformOwner(): Promise<string> {
  const client = db();
  const existing = await client.platformOwner.findUnique({
    where: { singleton: true },
    select: { userId: true },
  });
  if (existing) return existing.userId;

  try {
    return await client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('mt_arena_ci_platform_owner_initialization'))`;
      const ownerAfterLock = await tx.platformOwner.findUnique({
        where: { singleton: true },
        select: { userId: true },
      });
      if (ownerAfterLock) return ownerAfterLock.userId;

      const owner = await tx.user.create({
        data: {
          email: "match-results-ci-platform-owner-" + randomUUID().replace(/-/g, "") + "@example.test",
          displayName: "Isolated CI platform owner",
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
        },
        select: { id: true },
      });
      await tx.$executeRaw`
        INSERT INTO platform_owner_audits (
          id, action, actor_user_id, previous_owner_user_id,
          new_owner_user_id, reason, source_reference
        )
        VALUES (
          ${"match-results-owner-audit-" + randomUUID().replace(/-/g, "")},
          'INITIAL_ASSIGNMENT', NULL, NULL, ${owner.id},
          'Initial platform owner for isolated match result integration tests',
          'tournament-match-results.integration.spec.ts'
        )
      `;
      await tx.platformOwner.create({
        data: { singleton: true, userId: owner.id },
      });
      return owner.id;
    });
  } catch (error) {
    const isUniqueConflict = error !== null &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002";
    if (!isUniqueConflict) throw error;
    const concurrentOwner = await client.platformOwner.findUnique({
      where: { singleton: true },
      select: { userId: true },
    });
    if (concurrentOwner) return concurrentOwner.userId;
    throw error;
  }
}

async function createFixture(withNextMatch: boolean): Promise<Fixture> {
  const client = db();
  const actorUserId = await findOrCreateCiPlatformOwner();
  const suffix = "match-results-" + randomUUID();
  const creator = await client.user.create({
    data: {
      email: suffix + "-creator@example.test",
      displayName: "Match results fixture creator",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
    select: { id: true },
  });

  try {
    return await client.$transaction(async (tx) => {
      const game = await tx.game.create({
        data: { slug: suffix, name: "Match results integration fixture", isEnabled: true },
        select: { id: true },
      });
      const community = await tx.community.create({
        data: {
          gameId: game.id,
          slug: suffix,
          name: "Match results integration fixture",
          isEnabled: true,
        },
        select: { id: true },
      });
      const now = new Date();
      const tournament = await tx.tournament.create({
        data: {
          communityId: community.id,
          createdById: creator.id,
          titleEn: "Match results integration fixture",
          titleAr: "اختبار تكامل نتائج المباريات",
          descriptionEn: "Temporary isolated match results fixture",
          descriptionAr: "بيانات اختبار نتائج مباريات معزولة ومؤقتة",
          format: "SOLO",
          capacity: withNextMatch ? 3 : 2,
          status: "IN_PROGRESS",
          registrationClosesAt: new Date(now.getTime() - 60_000),
          startsAt: new Date(now.getTime() - 30_000),
          publishedAt: new Date(now.getTime() - 120_000),
        },
        select: { id: true },
      });

      const entries = [];
      for (let index = 0; index < (withNextMatch ? 3 : 2); index += 1) {
        const entry = await tx.tournamentEntry.create({
          data: { tournamentId: tournament.id, status: "REGISTERED" },
          select: { id: true },
        });
        entries.push(entry.id);
      }

      const bracket = await tx.tournamentBracket.create({
        data: {
          tournamentId: tournament.id,
          version: 1,
          status: "ACTIVE",
          formatSnapshot: "SOLO" satisfies TournamentFormat,
          entryCount: entries.length,
          roundCount: withNextMatch ? 2 : 1,
          seedingMethod: "REGISTRATION_ORDER",
          seedingSnapshot: entries.map((entryId, index) => ({ entryId, seed: index + 1 })),
          generatedByUserId: actorUserId,
        },
        select: { id: true },
      });
      const match = await tx.tournamentMatch.create({
        data: {
          bracketId: bracket.id,
          tournamentId: tournament.id,
          roundNumber: 1,
          matchNumber: 1,
          entryAId: entries[0],
          entryBId: entries[1],
          status: "SCHEDULED",
        },
        select: { id: true },
      });

      let nextMatchId: string | null = null;
      if (withNextMatch) {
        const nextMatch = await tx.tournamentMatch.create({
          data: {
            bracketId: bracket.id,
            tournamentId: tournament.id,
            roundNumber: 2,
            matchNumber: 1,
            entryAId: null,
            entryBId: entries[2],
            status: "SCHEDULED",
          },
          select: { id: true },
        });
        nextMatchId = nextMatch.id;
        await tx.tournamentMatch.update({
          where: { id: match.id },
          data: { nextMatchId, nextSlot: 1 },
        });
      }

      return {
        tournamentId: tournament.id,
        creatorId: creator.id,
        gameId: game.id,
        communityId: community.id,
        bracketId: bracket.id,
        matchId: match.id,
        nextMatchId,
        entryAId: entries[0],
        entryBId: entries[1],
        untouchedEntryId: withNextMatch ? entries[2] : null,
        actorUserId,
      };
    });
  } catch (error) {
    await client.user.delete({ where: { id: creator.id } });
    throw error;
  }
}

async function cleanupFixture(fixture: Fixture): Promise<void> {
  const client = db();
  const matchIds = fixture.nextMatchId
    ? [fixture.matchId, fixture.nextMatchId]
    : [fixture.matchId];
  const results = await client.tournamentMatchResult.findMany({
    where: { tournamentId: fixture.tournamentId },
    select: { id: true },
  });
  const resultIds = results.map((result) => result.id);

  await client.tournamentChampion.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentMatchResult.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.auditLog.deleteMany({
    where: {
      OR: [
        { targetType: "TOURNAMENT_MATCH", targetId: { in: matchIds } },
        { targetType: "TOURNAMENT_MATCH_RESULT", targetId: { in: resultIds } },
      ],
    },
  });
  await client.tournamentMatch.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentBracket.deleteMany({
    where: { id: fixture.bracketId },
  });
  await client.tournamentEntry.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournament.delete({
    where: { id: fixture.tournamentId },
  });
  await client.community.delete({
    where: { id: fixture.communityId },
  });
  await client.game.delete({
    where: { id: fixture.gameId },
  });
  await client.user.delete({
    where: { id: fixture.creatorId },
  });
}

async function withFixture(
  withNextMatch: boolean,
  run: (fixture: Fixture) => Promise<void>,
): Promise<void> {
  const fixture = await createFixture(withNextMatch);
  try {
    await run(fixture);
  } finally {
    await cleanupFixture(fixture);
  }
}

async function proposeNormalResult(fixture: Fixture, winnerEntryId: string) {
  await startTournamentMatch({
    matchId: fixture.matchId,
    actorUserId: fixture.actorUserId,
  });
  return submitTournamentMatchResult({
    matchId: fixture.matchId,
    actorUserId: fixture.actorUserId,
    winnerEntryId,
    resolutionType: "NORMAL",
    entryAPoints: winnerEntryId === fixture.entryAId ? 2 : 1,
    entryBPoints: winnerEntryId === fixture.entryBId ? 2 : 1,
  });
}

test("approving a NORMAL result completes the match and advances only its configured next slot", async () => {
  await withFixture(true, async (fixture) => {
    const proposed = await proposeNormalResult(fixture, fixture.entryAId);
    expect(proposed.status).toBe("PROPOSED");

    await expect(approveTournamentMatchResult({
      resultId: proposed.resultId,
      actorUserId: fixture.actorUserId,
    })).resolves.toMatchObject({ status: "APPROVED", isFinal: false });

    const result = await db().tournamentMatchResult.findUniqueOrThrow({
      where: { id: proposed.resultId },
    });
    expect(result).toMatchObject({ status: "APPROVED", activeApprovalKey: "ACTIVE" });

    const match = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.matchId },
    });
    expect(match).toMatchObject({
      status: "COMPLETED",
      winnerEntryId: fixture.entryAId,
    });

    const nextMatch = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.nextMatchId! },
    });
    expect(nextMatch).toMatchObject({
      entryAId: fixture.entryAId,
      entryBId: fixture.untouchedEntryId,
    });
    expect(await db().tournamentChampion.count({
      where: { tournamentId: fixture.tournamentId },
    })).toBe(0);
  });
});

test("approving a final single-match result creates exactly one champion with the winning entry", async () => {
  await withFixture(false, async (fixture) => {
    const proposed = await proposeNormalResult(fixture, fixture.entryBId);
    await expect(approveTournamentMatchResult({
      resultId: proposed.resultId,
      actorUserId: fixture.actorUserId,
    })).resolves.toMatchObject({ status: "APPROVED", isFinal: true });

    const champion = await db().tournamentChampion.findUniqueOrThrow({
      where: { tournamentId: fixture.tournamentId },
    });
    expect(champion).toMatchObject({
      resultId: proposed.resultId,
      winnerEntryId: fixture.entryBId,
      confirmedByUserId: fixture.actorUserId,
    });
    expect(await db().tournamentChampion.count({
      where: { tournamentId: fixture.tournamentId },
    })).toBe(1);
  });
});

test("a result that is no longer PROPOSED cannot be approved and causes no progression or champion", async () => {
  await withFixture(true, async (fixture) => {
    const proposed = await proposeNormalResult(fixture, fixture.entryAId);
    await db().tournamentMatchResult.update({
      where: { id: proposed.resultId },
      data: { status: "REJECTED", decidedByUserId: fixture.actorUserId, decidedAt: new Date() },
    });

    await expect(approveTournamentMatchResult({
      resultId: proposed.resultId,
      actorUserId: fixture.actorUserId,
    })).rejects.toThrow("TOURNAMENT_MATCH_RESULT_NOT_PROPOSED");

    const nextMatch = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.nextMatchId! },
    });
    expect(nextMatch).toMatchObject({
      entryAId: null,
      entryBId: fixture.untouchedEntryId,
    });
    expect(await db().tournamentChampion.count({
      where: { tournamentId: fixture.tournamentId },
    })).toBe(0);
  });
});

test("approving the same result twice is rejected without duplicate progression or championship", async () => {
  await withFixture(true, async (fixture) => {
    const proposed = await proposeNormalResult(fixture, fixture.entryAId);
    await approveTournamentMatchResult({
      resultId: proposed.resultId,
      actorUserId: fixture.actorUserId,
    });

    await expect(approveTournamentMatchResult({
      resultId: proposed.resultId,
      actorUserId: fixture.actorUserId,
    })).rejects.toThrow("TOURNAMENT_MATCH_RESULT_NOT_PROPOSED");

    const nextMatch = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.nextMatchId! },
    });
    expect(nextMatch).toMatchObject({
      entryAId: fixture.entryAId,
      entryBId: fixture.untouchedEntryId,
    });
    expect(await db().tournamentMatch.count({
      where: { tournamentId: fixture.tournamentId, winnerEntryId: fixture.entryAId },
    })).toBe(1);
    expect(await db().tournamentChampion.count({
      where: { tournamentId: fixture.tournamentId },
    })).toBe(0);
    expect(await db().auditLog.count({
      where: {
        targetType: "TOURNAMENT_MATCH_RESULT",
        targetId: proposed.resultId,
        action: "TOURNAMENT_MATCH_RESULT_APPROVED",
      },
    })).toBe(1);
  });
});
