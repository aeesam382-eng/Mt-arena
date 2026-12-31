import { randomUUID } from "node:crypto";
import { PrismaClient, type TournamentFormat } from "@prisma/client";
import { expect, test } from "@playwright/test";
import {
  approveTournamentMatchResult,
  correctTournamentMatchResult,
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
  reservationId?: string;
  targetTournamentId?: string;
  payoutBatchId?: string;
  payoutItemId?: string;
  rewardLedgerId?: string;
  walletId?: string;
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
          email: "match-correction-ci-platform-owner-" + randomUUID().replace(/-/g, "") + "@example.test",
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
          ${"match-correction-owner-audit-" + randomUUID().replace(/-/g, "")},
          'INITIAL_ASSIGNMENT', NULL, NULL, ${owner.id},
          'Initial platform owner for isolated match correction integration tests',
          'tournament-match-results-correction.integration.spec.ts'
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
  const suffix = "match-correction-" + randomUUID();
  const creator = await client.user.create({
    data: {
      email: suffix + "-creator@example.test",
      displayName: "Match correction fixture creator",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
    select: { id: true },
  });

  try {
    return await client.$transaction(async (tx) => {
      const game = await tx.game.create({
        data: { slug: suffix, name: "Match correction integration fixture", isEnabled: true },
        select: { id: true },
      });
      const community = await tx.community.create({
        data: {
          gameId: game.id,
          slug: suffix,
          name: "Match correction integration fixture",
          isEnabled: true,
        },
        select: { id: true },
      });
      const now = new Date();
      const tournament = await tx.tournament.create({
        data: {
          communityId: community.id,
          createdById: creator.id,
          titleEn: "Match correction integration fixture",
          titleAr: "اختبار تكامل تصحيح نتائج المباريات",
          descriptionEn: "Temporary isolated match correction fixture",
          descriptionAr: "بيانات اختبار تصحيح نتائج مباريات معزولة",
          format: "SOLO",
          capacity: withNextMatch ? 3 : 2,
          status: "IN_PROGRESS",
          registrationClosesAt: new Date(now.getTime() - 60_000),
          startsAt: new Date(now.getTime() - 30_000),
          publishedAt: new Date(now.getTime() - 120_000),
        },
        select: { id: true },
      });

      const entries: string[] = [];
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

  if (fixture.reservationId) {
    await client.championReservation.deleteMany({ where: { id: fixture.reservationId } });
  }
  // RewardLedger is append-only. Keep its referenced wallet, payout item/batch,
  // tournament, community, and user when this fixture has created a ledger row.
  if (!fixture.rewardLedgerId) {
    if (fixture.walletId) {
      await client.communityPointsWallet.deleteMany({ where: { id: fixture.walletId } });
    }
    if (fixture.payoutItemId) {
      await client.rewardPayoutItem.deleteMany({ where: { id: fixture.payoutItemId } });
    }
    if (fixture.payoutBatchId) {
      await client.rewardPayoutBatch.deleteMany({ where: { id: fixture.payoutBatchId } });
    }
  }
  await client.tournamentChampion.deleteMany({ where: { tournamentId: fixture.tournamentId } });
  await client.tournamentMatchResult.deleteMany({
    where: { tournamentId: fixture.tournamentId, supersedesResultId: { not: null } },
  });
  await client.tournamentMatchResult.deleteMany({ where: { tournamentId: fixture.tournamentId } });
  await client.auditLog.deleteMany({
    where: {
      OR: [
        { targetType: "TOURNAMENT_MATCH", targetId: { in: matchIds } },
        { targetType: "TOURNAMENT_MATCH_RESULT", targetId: { in: resultIds } },
      ],
    },
  });
  await client.tournamentMatch.deleteMany({ where: { tournamentId: fixture.tournamentId } });
  await client.tournamentBracket.deleteMany({ where: { id: fixture.bracketId } });
  await client.tournamentEntry.deleteMany({ where: { tournamentId: fixture.tournamentId } });
  if (!fixture.rewardLedgerId) {
    await client.tournament.deleteMany({ where: { id: fixture.tournamentId } });
  }
  if (fixture.targetTournamentId) {
    await client.tournament.deleteMany({ where: { id: fixture.targetTournamentId } });
  }
  if (!fixture.rewardLedgerId) {
    await client.community.deleteMany({ where: { id: fixture.communityId } });
    await client.game.deleteMany({ where: { id: fixture.gameId } });
    await client.user.deleteMany({ where: { id: fixture.creatorId } });
  }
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

async function approveOriginalResult(fixture: Fixture) {
  await startTournamentMatch({
    matchId: fixture.matchId,
    actorUserId: fixture.actorUserId,
  });
  const proposed = await submitTournamentMatchResult({
    matchId: fixture.matchId,
    actorUserId: fixture.actorUserId,
    winnerEntryId: fixture.entryAId,
    resolutionType: "NORMAL",
    entryAPoints: 2,
    entryBPoints: 1,
  });
  await approveTournamentMatchResult({
    resultId: proposed.resultId,
    actorUserId: fixture.actorUserId,
  });
  return proposed.resultId;
}

async function correctToOtherWinner(fixture: Fixture, resultId: string) {
  return correctTournamentMatchResult({
    resultId,
    actorUserId: fixture.actorUserId,
    winnerEntryId: fixture.entryBId,
    resolutionType: "NORMAL",
    entryAPoints: 1,
    entryBPoints: 2,
    correctionReason: "Verified match evidence confirms the other participant won.",
  });
}

async function expectOriginalStateUnchanged(
  fixture: Fixture,
  originalResultId: string,
): Promise<void> {
  const original = await db().tournamentMatchResult.findUniqueOrThrow({
    where: { id: originalResultId },
  });
  expect(original).toMatchObject({ status: "APPROVED", activeApprovalKey: "ACTIVE" });

  const match = await db().tournamentMatch.findUniqueOrThrow({
    where: { id: fixture.matchId },
  });
  expect(match).toMatchObject({ status: "COMPLETED", winnerEntryId: fixture.entryAId });

  if (fixture.nextMatchId) {
    const nextMatch = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.nextMatchId },
    });
    expect(nextMatch).toMatchObject({
      entryAId: fixture.entryAId,
      entryBId: fixture.untouchedEntryId,
    });
  } else {
    const champion = await db().tournamentChampion.findUniqueOrThrow({
      where: { tournamentId: fixture.tournamentId },
    });
    expect(champion).toMatchObject({
      resultId: originalResultId,
      winnerEntryId: fixture.entryAId,
    });
  }

  expect(await db().tournamentMatchResult.count({
    where: { tournamentId: fixture.tournamentId },
  })).toBe(1);
}

test("correcting an approved result before the next match starts replaces the active approval and advances the corrected winner", async () => {
  await withFixture(true, async (fixture) => {
    const originalResultId = await approveOriginalResult(fixture);
    const correction = await correctToOtherWinner(fixture, originalResultId);

    expect(correction).toMatchObject({
      supersedesResultId: originalResultId,
      status: "APPROVED",
      matchId: fixture.matchId,
    });

    const original = await db().tournamentMatchResult.findUniqueOrThrow({
      where: { id: originalResultId },
    });
    expect(original).toMatchObject({ status: "CORRECTED", activeApprovalKey: null });
    expect(original.correctionReason).toBe("Verified match evidence confirms the other participant won.");

    const corrected = await db().tournamentMatchResult.findUniqueOrThrow({
      where: { id: correction.resultId },
    });
    expect(corrected).toMatchObject({
      status: "APPROVED",
      activeApprovalKey: "ACTIVE",
      supersedesResultId: originalResultId,
      winnerEntryId: fixture.entryBId,
      decidedByUserId: fixture.actorUserId,
    });
    expect(await db().tournamentMatchResult.count({
      where: { matchId: fixture.matchId, activeApprovalKey: "ACTIVE" },
    })).toBe(1);

    const match = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.matchId },
    });
    expect(match).toMatchObject({ status: "COMPLETED", winnerEntryId: fixture.entryBId });

    const nextMatch = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.nextMatchId! },
    });
    expect(nextMatch).toMatchObject({
      entryAId: fixture.entryBId,
      entryBId: fixture.untouchedEntryId,
    });
    expect(await db().tournamentChampion.count({
      where: { tournamentId: fixture.tournamentId },
    })).toBe(0);
  });
});

test("correcting a final result before any reward exists updates the single champion without creating a duplicate", async () => {
  await withFixture(false, async (fixture) => {
    const originalResultId = await approveOriginalResult(fixture);
    expect(await db().rewardLedger.count({
      where: { tournamentId: fixture.tournamentId },
    })).toBe(0);

    const championBefore = await db().tournamentChampion.findUniqueOrThrow({
      where: { tournamentId: fixture.tournamentId },
    });
    const correction = await correctToOtherWinner(fixture, originalResultId);

    const original = await db().tournamentMatchResult.findUniqueOrThrow({
      where: { id: originalResultId },
    });
    expect(original).toMatchObject({ status: "CORRECTED", activeApprovalKey: null });
    const corrected = await db().tournamentMatchResult.findUniqueOrThrow({
      where: { id: correction.resultId },
    });
    expect(corrected).toMatchObject({
      status: "APPROVED",
      activeApprovalKey: "ACTIVE",
      supersedesResultId: originalResultId,
      winnerEntryId: fixture.entryBId,
    });

    const championAfter = await db().tournamentChampion.findUniqueOrThrow({
      where: { tournamentId: fixture.tournamentId },
    });
    expect(championAfter.id).toBe(championBefore.id);
    expect(championAfter).toMatchObject({
      resultId: correction.resultId,
      winnerEntryId: fixture.entryBId,
      confirmedByUserId: fixture.actorUserId,
    });
    expect(await db().tournamentChampion.count({
      where: { tournamentId: fixture.tournamentId },
    })).toBe(1);
    expect(await db().tournamentMatchResult.count({
      where: { matchId: fixture.matchId, activeApprovalKey: "ACTIVE" },
    })).toBe(1);
  });
});

test("correction is rejected after the next match has started and leaves the original winner and bracket slot unchanged", async () => {
  await withFixture(true, async (fixture) => {
    const originalResultId = await approveOriginalResult(fixture);
    await startTournamentMatch({
      matchId: fixture.nextMatchId!,
      actorUserId: fixture.actorUserId,
    });

    await expect(correctToOtherWinner(fixture, originalResultId)).rejects.toThrow(
      "TOURNAMENT_RESULT_CORRECTION_LOCKED_NEXT_MATCH_STARTED",
    );
    await expectOriginalStateUnchanged(fixture, originalResultId);

    const nextMatch = await db().tournamentMatch.findUniqueOrThrow({
      where: { id: fixture.nextMatchId! },
    });
    expect(nextMatch.status).toBe("IN_PROGRESS");
    expect(nextMatch.startedAt).not.toBeNull();
  });
});

test("correction is rejected when a ChampionReservation is linked to the source tournament", async () => {
  await withFixture(true, async (fixture) => {
    const originalResultId = await approveOriginalResult(fixture);
    const now = new Date();
    const target = await db().tournament.create({
      data: {
        communityId: fixture.communityId,
        createdById: fixture.creatorId,
        titleEn: "Reservation target fixture",
        descriptionEn: "Temporary target for correction guard coverage",
        format: "SOLO",
        capacity: 2,
        status: "PUBLISHED",
        registrationClosesAt: new Date(now.getTime() + 60_000),
        startsAt: new Date(now.getTime() + 120_000),
      },
      select: { id: true },
    });
    fixture.targetTournamentId = target.id;

    const reservation = await db().championReservation.create({
      data: {
        idempotencyKey: "match-correction-reservation-" + randomUUID(),
        sourceTournamentId: fixture.tournamentId,
        targetTournamentId: target.id,
        communityId: fixture.communityId,
        slotNumber: 1,
        winningUserId: fixture.creatorId,
        rosterUserIds: [fixture.creatorId],
        status: "RESERVED",
        expiresAt: new Date(now.getTime() + 300_000),
      },
      select: { id: true },
    });
    fixture.reservationId = reservation.id;

    await expect(correctToOtherWinner(fixture, originalResultId)).rejects.toThrow(
      "TOURNAMENT_RESULT_CORRECTION_LOCKED_CHAMPION_RESERVATION",
    );
    await expectOriginalStateUnchanged(fixture, originalResultId);
  });
});

test("correction is rejected when a RewardPayoutItem is linked through the tournament RewardLedger", async () => {
  await withFixture(true, async (fixture) => {
    const originalResultId = await approveOriginalResult(fixture);
    const suffix = "match-correction-payout-" + randomUUID();
    const batch = await db().rewardPayoutBatch.create({
      data: {
        batchKey: suffix,
        status: "DRAFT",
        preparedById: fixture.actorUserId,
      },
      select: { id: true },
    });
    fixture.payoutBatchId = batch.id;

    const payoutItem = await db().rewardPayoutItem.create({
      data: {
        batchId: batch.id,
        userId: fixture.creatorId,
        communityId: fixture.communityId,
        assetType: "POINTS",
        amount: 25,
        idempotencyKey: suffix + "-item",
        preparedById: fixture.actorUserId,
      },
      select: { id: true },
    });
    fixture.payoutItemId = payoutItem.id;

    const wallet = await db().communityPointsWallet.create({
      data: {
        id: "cpw_" + randomUUID().replace(/-/g, ""),
        userId: fixture.creatorId,
        communityId: fixture.communityId,
      },
      select: { id: true },
    });
    fixture.walletId = wallet.id;

    const ledger = await db().rewardLedger.create({
      data: {
        idempotencyKey: suffix + "-ledger",
        userId: fixture.creatorId,
        communityId: fixture.communityId,
        tournamentId: fixture.tournamentId,
        assetType: "POINTS",
        amount: 25,
        walletId: wallet.id,
        reason: "Tournament reward payout correction guard fixture",
        rewardPayoutItemId: payoutItem.id,
        createdByUserId: fixture.actorUserId,
      },
      select: { id: true },
    });
    fixture.rewardLedgerId = ledger.id;

    await expect(correctToOtherWinner(fixture, originalResultId)).rejects.toThrow(
      "TOURNAMENT_RESULT_CORRECTION_LOCKED_REWARD_PAYOUT",
    );
    await expectOriginalStateUnchanged(fixture, originalResultId);

    expect(await db().rewardLedger.count({
      where: { id: ledger.id, tournamentId: fixture.tournamentId, rewardPayoutItemId: payoutItem.id },
    })).toBe(1);
  });
});
