import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { createChampionPayout } from "../../src/lib/tournaments/champion-payout-service";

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

type FixtureOptions = {
  withChampion?: boolean;
  withSnapshot?: boolean;
  withAcceptedCaptain?: boolean;
  announcedRewards?: unknown;
};

type Fixture = {
  tournamentId: string;
  creatorId: string;
  gameId: string;
  communityId: string;
  winnerEntryId: string;
  winnerUserId: string;
  resultId: string;
  snapshotId: string | null;
  batchKey: string;
  idempotencyKey: string;
};

function db(): PrismaClient {
  if (!prisma) throw new Error("The isolated local mt_arena_ci database is required.");
  return prisma;
}

async function createFixture(options: FixtureOptions = {}): Promise<Fixture> {
  const client = db();
  const suffix = "champion-payout-" + randomUUID();
  const creator = await client.user.create({
    data: {
      email: suffix + "-creator@example.test",
      displayName: "Champion payout fixture creator",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
    select: { id: true },
  });

  try {
    return await client.$transaction(async (tx) => {
      const game = await tx.game.create({
        data: { slug: suffix, name: "Champion payout integration fixture", isEnabled: true },
        select: { id: true },
      });
      const community = await tx.community.create({
        data: {
          gameId: game.id,
          slug: suffix,
          name: "Champion payout integration fixture",
          isEnabled: true,
        },
        select: { id: true },
      });
      const tournament = await tx.tournament.create({
        data: {
          communityId: community.id,
          createdById: creator.id,
          titleEn: "Champion payout integration fixture",
          titleAr: "اختبار تكامل صرف البطل",
          descriptionEn: "Temporary isolated champion payout fixture",
          descriptionAr: "بيانات اختبار صرف البطل معزولة ومؤقتة",
          format: "SOLO",
          capacity: 2,
          status: "COMPLETED",
          registrationClosesAt: new Date(Date.now() - 60_000),
          startsAt: new Date(Date.now() - 30_000),
          publishedAt: new Date(Date.now() - 120_000),
        },
        select: { id: true },
      });
      const winnerEntry = await tx.tournamentEntry.create({
        data: { tournamentId: tournament.id, status: "REGISTERED" },
        select: { id: true },
      });
      const otherEntry = await tx.tournamentEntry.create({
        data: { tournamentId: tournament.id, status: "REGISTERED" },
        select: { id: true },
      });
      const winnerUser = await tx.user.create({
        data: {
          email: suffix + "-winner@example.test",
          displayName: "Accepted champion captain",
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
        },
        select: { id: true },
      });
      if (options.withAcceptedCaptain !== false) {
        await tx.tournamentEntryMember.create({
          data: {
            tournamentId: tournament.id,
            entryId: winnerEntry.id,
            userId: winnerUser.id,
            role: "CAPTAIN",
            status: "ACCEPTED",
            respondedAt: new Date(),
          },
        });
      }
      const bracket = await tx.tournamentBracket.create({
        data: {
          tournamentId: tournament.id,
          version: 1,
          formatSnapshot: "SOLO",
          entryCount: 2,
          roundCount: 1,
          seedingSnapshot: [
            { entryId: winnerEntry.id, seed: 1 },
            { entryId: otherEntry.id, seed: 2 },
          ],
          generatedByUserId: creator.id,
        },
        select: { id: true },
      });
      const match = await tx.tournamentMatch.create({
        data: {
          bracketId: bracket.id,
          tournamentId: tournament.id,
          roundNumber: 1,
          matchNumber: 1,
          entryAId: winnerEntry.id,
          entryBId: otherEntry.id,
          status: "COMPLETED",
          winnerEntryId: winnerEntry.id,
        },
        select: { id: true },
      });
      const result = await tx.tournamentMatchResult.create({
        data: {
          tournamentId: tournament.id,
          matchId: match.id,
          status: "APPROVED",
          resolutionType: "NORMAL",
          winnerEntryId: winnerEntry.id,
          entryAPoints: 2,
          entryBPoints: 1,
          submittedByUserId: creator.id,
          decidedByUserId: creator.id,
          decidedAt: new Date(),
          activeApprovalKey: "ACTIVE",
        },
        select: { id: true },
      });
      if (options.withChampion !== false) {
        await tx.tournamentChampion.create({
          data: {
            tournamentId: tournament.id,
            resultId: result.id,
            winnerEntryId: winnerEntry.id,
            confirmedByUserId: creator.id,
          },
        });
      }

      let snapshotId: string | null = null;
      if (options.withSnapshot !== false) {
        const snapshot = await tx.tournamentRewardSnapshot.create({
          data: {
            tournamentId: tournament.id,
            policyVersion: "champion-policy-v1",
            policySnapshot: { version: 1 },
            mvpFormula: { version: 1 },
            announcedRewards: options.announcedRewards ?? {
              champion: { asset: "POINTS", amount: "125.5000" },
            },
            frozenAt: new Date("2026-12-01T12:00:00.000Z"),
          },
          select: { id: true },
        });
        snapshotId = snapshot.id;
      }

      return {
        tournamentId: tournament.id,
        creatorId: creator.id,
        gameId: game.id,
        communityId: community.id,
        winnerEntryId: winnerEntry.id,
        winnerUserId: winnerUser.id,
        resultId: result.id,
        snapshotId,
        batchKey: `tournament-champion:${tournament.id}`,
        idempotencyKey: `tournament-champion:${tournament.id}:champion`,
      };
    });
  } catch (error) {
    await client.user.delete({ where: { id: creator.id } });
    throw error;
  }
}

async function cleanupFixture(fixture: Fixture): Promise<void> {
  const client = db();
  await client.rewardPayoutItem.deleteMany({
    where: { idempotencyKey: fixture.idempotencyKey },
  });
  await client.rewardPayoutBatch.deleteMany({
    where: { batchKey: fixture.batchKey },
  });
  await client.tournamentChampion.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentRewardSnapshot.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentMatchResult.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentMatch.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentBracket.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentEntryMember.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentEntry.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournament.delete({
    where: { id: fixture.tournamentId },
  });
  await client.user.delete({
    where: { id: fixture.winnerUserId },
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
  run: (fixture: Fixture) => Promise<void>,
  options: FixtureOptions = {},
): Promise<void> {
  const fixture = await createFixture(options);
  try {
    await run(fixture);
  } finally {
    await cleanupFixture(fixture);
  }
}

async function expectNoPayout(fixture: Fixture): Promise<void> {
  expect(await db().rewardPayoutBatch.count({
    where: { batchKey: fixture.batchKey },
  })).toBe(0);
  expect(await db().rewardPayoutItem.count({
    where: { idempotencyKey: fixture.idempotencyKey },
  })).toBe(0);
}

test.describe("Tournament champion payout PostgreSQL integration", () => {
  test("prepares one champion payout from the frozen snapshot for the accepted winning captain", async () => {
    await withFixture(async (fixture) => {
      const result = await createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      });

      expect(result.batch).toMatchObject({
        batchKey: fixture.batchKey,
        status: "PREPARED",
        preparedById: fixture.creatorId,
        assetType: "POINTS",
      });
      expect(result.item).toMatchObject({
        batchId: result.batch.id,
        userId: fixture.winnerUserId,
        communityId: fixture.communityId,
        assetType: "POINTS",
        currencyCode: null,
        gameCurrencyName: null,
        status: "PREPARED",
        idempotencyKey: fixture.idempotencyKey,
        preparedById: fixture.creatorId,
        metadata: {
          sourceType: "TOURNAMENT_CHAMPION",
          sourceTournamentId: fixture.tournamentId,
          sourceResultId: fixture.resultId,
          sourceSnapshotId: fixture.snapshotId,
          sourceSnapshotPolicyVersion: "champion-policy-v1",
          sourceSnapshotFrozenAt: "2026-12-01T12:00:00.000Z",
        },
      });
      expect(result.item.amount.toString()).toBe("125.5");
      expect(await db().rewardPayoutBatch.count({
        where: { batchKey: fixture.batchKey },
      })).toBe(1);
      expect(await db().rewardPayoutItem.count({
        where: { idempotencyKey: fixture.idempotencyKey },
      })).toBe(1);
    });
  });

  test("repeated requests return the same prepared batch and item without creating duplicates", async () => {
    await withFixture(async (fixture) => {
      const first = await createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      });
      const second = await createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      });

      expect(second.batch.id).toBe(first.batch.id);
      expect(second.item.id).toBe(first.item.id);
      expect(await db().rewardPayoutBatch.count({
        where: { batchKey: fixture.batchKey },
      })).toBe(1);
      expect(await db().rewardPayoutItem.count({
        where: { idempotencyKey: fixture.idempotencyKey },
      })).toBe(1);
    });
  });

  test("repeated requests return the same batch and item after both advance to APPROVED", async () => {
    await withFixture(async (fixture) => {
      const first = await createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      });
      const approvedAt = new Date();
      await db().rewardPayoutBatch.update({
        where: { id: first.batch.id },
        data: { status: "APPROVED", approvedById: fixture.creatorId, approvedAt },
      });
      await db().rewardPayoutItem.update({
        where: { id: first.item.id },
        data: { status: "APPROVED", approvedById: fixture.creatorId, approvedAt },
      });

      const second = await createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      });

      expect(second.batch.id).toBe(first.batch.id);
      expect(second.item.id).toBe(first.item.id);
      expect(second.batch.status).toBe("APPROVED");
      expect(second.item.status).toBe("APPROVED");
      expect(await db().rewardPayoutBatch.count({
        where: { batchKey: fixture.batchKey },
      })).toBe(1);
      expect(await db().rewardPayoutItem.count({
        where: { idempotencyKey: fixture.idempotencyKey },
      })).toBe(1);
    });
  });

  test("rejects an existing payout whose amount differs from the frozen champion source", async () => {
    await withFixture(async (fixture) => {
      const first = await createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      });
      await db().rewardPayoutItem.update({
        where: { id: first.item.id },
        data: { amount: "126.0000" },
      });

      await expect(createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      })).rejects.toThrow("CHAMPION_PAYOUT_CONFLICT");

      expect(await db().rewardPayoutBatch.count({
        where: { batchKey: fixture.batchKey },
      })).toBe(1);
      expect(await db().rewardPayoutItem.count({
        where: { idempotencyKey: fixture.idempotencyKey },
      })).toBe(1);
    });
  });

  test("rejects a missing champion without creating a payout batch", async () => {
    await withFixture(async (fixture) => {
      await expect(createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      })).rejects.toThrow("CHAMPION_PAYOUT_CHAMPION_NOT_FOUND");
      await expectNoPayout(fixture);
    }, { withChampion: false });
  });

  test("rejects a missing frozen reward snapshot without creating a payout batch", async () => {
    await withFixture(async (fixture) => {
      await expect(createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      })).rejects.toThrow("CHAMPION_PAYOUT_SNAPSHOT_NOT_FOUND");
      await expectNoPayout(fixture);
    }, { withSnapshot: false });
  });

  test("rejects an invalid frozen champion reward policy without creating a payout batch", async () => {
    await withFixture(async (fixture) => {
      await expect(createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      })).rejects.toThrow("CHAMPION_PAYOUT_POLICY_INVALID");
      await expectNoPayout(fixture);
    }, { announcedRewards: { champion: { asset: "POINTS", amount: "0" } } });
  });

  test("rejects a missing accepted captain without creating a payout batch", async () => {
    await withFixture(async (fixture) => {
      await expect(createChampionPayout({
        tournamentId: fixture.tournamentId,
        actorUserId: fixture.creatorId,
      })).rejects.toThrow("CHAMPION_PAYOUT_CAPTAIN_NOT_FOUND");
      await expectNoPayout(fixture);
    }, { withAcceptedCaptain: false });
  });
});
