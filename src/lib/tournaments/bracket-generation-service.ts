import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasAdminPermission } from "@/lib/admin-authorization";

const BRACKET_PERMISSION = "tournaments.bracket.manage";
const MIN_BRACKET_ENTRIES = 2;
const SEEDING_METHOD = "REGISTRATION_ORDER";
const MAX_REASON_LENGTH = 500;

type GenerateTournamentBracketInput = {
  tournamentId: string;
  actorUserId: string;
  reason?: string;
};

type EntrySeed = {
  entryId: string;
  seed: number;
};

type MatchDraft = {
  id: string;
  roundNumber: number;
  matchNumber: number;
  entryAId: string | null;
  entryBId: string | null;
  winnerEntryId: null;
  nextMatchId: string | null;
  nextSlot: number | null;
  status: "SCHEDULED" | "BYE";
  startedAt: null;
  completedAt: null;
};

function normalizeReason(value?: string): string {
  const reason = value?.trim() ?? "";

  if (!reason) {
    throw new Error("BRACKET_REGENERATION_REASON_REQUIRED");
  }

  if (reason.length > MAX_REASON_LENGTH) {
    throw new Error("BRACKET_REASON_TOO_LONG");
  }

  return reason;
}

/**
 * Authorization is checked independently of admin.access.
 * The configured platform owner retains the owner override.
 * All authorization failures are closed.
 */
async function assertBracketPermission(actorUserId: string): Promise<void> {
  try {
    const owner = await prisma.platformOwner.findUnique({
      where: { singleton: true },
      select: { userId: true },
    });

    if (owner?.userId === actorUserId) {
      return;
    }

    if (await hasAdminPermission(actorUserId, BRACKET_PERMISSION)) {
      return;
    }

    throw new Error("BRACKET_PERMISSION_DENIED");
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "BRACKET_PERMISSION_DENIED"
    ) {
      throw error;
    }

    throw new Error("BRACKET_AUTHORIZATION_CHECK_FAILED");
  }
}

/**
 * Standard tournament seeding:
 * 2:  [1, 2]
 * 4:  [1, 4, 2, 3]
 * 8:  [1, 8, 4, 5, 2, 7, 3, 6]
 */
function getStandardSeedPositions(size: number): number[] {
  let positions = [1, 2];

  while (positions.length < size) {
    const nextSize = positions.length * 2;

    positions = positions.flatMap((seed) => [
      seed,
      nextSize + 1 - seed,
    ]);
  }

  return positions;
}

function buildBracketMatches(entries: EntrySeed[]): {
  matches: MatchDraft[];
  roundCount: number;
} {
  const entryCount = entries.length;

  if (entryCount < MIN_BRACKET_ENTRIES) {
    throw new Error("BRACKET_MINIMUM_ENTRIES_NOT_MET");
  }

  let bracketSize = 2;

  while (bracketSize < entryCount) {
    bracketSize *= 2;
  }

  const roundCount = Math.log2(bracketSize);
  const positions = getStandardSeedPositions(bracketSize);

  const entriesBySeed = new Map(
    entries.map((entry) => [entry.seed, entry.entryId]),
  );

  const rounds: MatchDraft[][] = [];

  // First round: apply standard seeding and distribute BYEs.
  const firstRound: MatchDraft[] = [];

  for (let i = 0; i < bracketSize; i += 2) {
    const entryAId = entriesBySeed.get(positions[i]) ?? null;
    const entryBId = entriesBySeed.get(positions[i + 1]) ?? null;

    if (!entryAId && !entryBId) {
      throw new Error("BRACKET_EMPTY_MATCH_INVALID");
    }

    firstRound.push({
      id: randomUUID(),
      roundNumber: 1,
      matchNumber: i / 2 + 1,
      entryAId,
      entryBId,
      winnerEntryId: null,
      nextMatchId: null,
      nextSlot: null,
      status:
        entryAId === null || entryBId === null
          ? "BYE"
          : "SCHEDULED",
      startedAt: null,
      completedAt: null,
    });
  }

  rounds.push(firstRound);

  // Pre-create every subsequent round.
  for (let round = 2; round <= roundCount; round++) {
    const previousRound = rounds[round - 2];
    const currentRound: MatchDraft[] = [];

    for (let i = 0; i < previousRound.length / 2; i++) {
      currentRound.push({
        id: randomUUID(),
        roundNumber: round,
        matchNumber: i + 1,
        entryAId: null,
        entryBId: null,
        winnerEntryId: null,
        nextMatchId: null,
        nextSlot: null,
        status: "SCHEDULED",
        startedAt: null,
        completedAt: null,
      });
    }

    rounds.push(currentRound);
  }

  // Link every match to its next match and destination slot.
  for (let round = 0; round < rounds.length - 1; round++) {
    const currentRound = rounds[round];
    const nextRound = rounds[round + 1];

    for (let i = 0; i < currentRound.length; i++) {
      const match = currentRound[i];
      const nextMatch = nextRound[Math.floor(i / 2)];
      const nextSlot = (i % 2) + 1;

      match.nextMatchId = nextMatch.id;
      match.nextSlot = nextSlot;

      // A BYE advances the participant directly into the
      // next match's slot without recording a winner.
      if (match.status === "BYE") {
        const advancingEntry =
          match.entryAId ?? match.entryBId;

        if (!advancingEntry) {
          throw new Error("BRACKET_BYE_ENTRY_MISSING");
        }

        if (nextSlot === 1) {
          if (nextMatch.entryAId !== null) {
            throw new Error("BRACKET_NEXT_SLOT_CONFLICT");
          }

          nextMatch.entryAId = advancingEntry;
        } else {
          if (nextMatch.entryBId !== null) {
            throw new Error("BRACKET_NEXT_SLOT_CONFLICT");
          }

          nextMatch.entryBId = advancingEntry;
        }
      }
    }
  }

  return {
    matches: rounds.flat(),
    roundCount,
  };
}

export async function generateTournamentBracket(
  input: GenerateTournamentBracketInput,
) {
  const tournamentId = input.tournamentId.trim();
  const actorUserId = input.actorUserId.trim();

  if (!tournamentId || !actorUserId) {
    throw new Error("INVALID_BRACKET_GENERATION_SCOPE");
  }

  await assertBracketPermission(actorUserId);

  return prisma.$transaction(
    async (tx) => {
      // Serialize all bracket generation and replacement
      // operations for this tournament.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Tournament"
        WHERE "id" = ${tournamentId}
        FOR UPDATE
      `;

      if (locked.length !== 1) {
        throw new Error("TOURNAMENT_NOT_FOUND");
      }

      const tournament = await tx.tournament.findUnique({
        where: { id: tournamentId },
        select: {
          id: true,
          status: true,
          format: true,
          startsAt: true,
        },
      });

      if (!tournament) {
        throw new Error("TOURNAMENT_NOT_FOUND");
      }

      const now = new Date();

      if (tournament.status !== "REGISTRATION_CLOSED") {
        throw new Error("BRACKET_REGISTRATION_NOT_CLOSED");
      }

      if (tournament.startsAt <= now) {
        throw new Error("BRACKET_TOURNAMENT_ALREADY_STARTED");
      }

      const activeBracket = await tx.tournamentBracket.findFirst({
        where: {
          tournamentId,
          status: "ACTIVE",
        },
        select: {
          id: true,
          version: true,
        },
      });

      let regenerationReason: string | null = null;

      if (activeBracket) {
        regenerationReason = normalizeReason(input.reason);

        const startedMatches = await tx.tournamentMatch.count({
          where: {
            bracketId: activeBracket.id,
            OR: [
              { startedAt: { not: null } },
              { completedAt: { not: null } },
              { status: "IN_PROGRESS" },
              { status: "COMPLETED" },
            ],
          },
        });

        if (startedMatches > 0) {
          throw new Error("BRACKET_REGENERATION_LOCKED");
        }

        // Retire the previous version before inserting the new
        // active version, preserving the partial unique index.
        const superseded = await tx.tournamentBracket.updateMany({
          where: {
            id: activeBracket.id,
            tournamentId,
            status: "ACTIVE",
          },
          data: {
            status: "SUPERSEDED",
            supersededAt: now,
            supersededByUserId: actorUserId,
            supersessionReason: regenerationReason,
          },
        });

        if (superseded.count !== 1) {
          throw new Error("BRACKET_REGENERATION_CONFLICT");
        }
      }

      // Only fully registered entries qualify.
      // PENDING_ROSTER, WITHDRAWN and DISQUALIFIED are excluded.
      const eligibleEntries = await tx.tournamentEntry.findMany({
        where: {
          tournamentId,
          status: "REGISTERED",
        },
        orderBy: [
          { createdAt: "asc" },
          { id: "asc" },
        ],
        select: {
          id: true,
        },
      });

      if (eligibleEntries.length < MIN_BRACKET_ENTRIES) {
        throw new Error("BRACKET_MINIMUM_ENTRIES_NOT_MET");
      }

      const seeds: EntrySeed[] = eligibleEntries.map(
        (entry, index) => ({
          entryId: entry.id,
          seed: index + 1,
        }),
      );

      const { matches, roundCount } =
        buildBracketMatches(seeds);

      const latestVersion = await tx.tournamentBracket.aggregate({
        where: { tournamentId },
        _max: { version: true },
      });

      const version = (latestVersion._max.version ?? 0) + 1;
      const bracketId = randomUUID();

      const bracket = await tx.tournamentBracket.create({
        data: {
          id: bracketId,
          tournamentId,
          version,
          status: "ACTIVE",
          formatSnapshot: tournament.format,
          entryCount: eligibleEntries.length,
          roundCount,
          seedingMethod: SEEDING_METHOD,
          seedingSnapshot: seeds as Prisma.InputJsonValue,
          generatedByUserId: actorUserId,
        },
        select: {
          id: true,
          version: true,
          entryCount: true,
          roundCount: true,
        },
      });

      await tx.tournamentMatch.createMany({
        data: matches.map((match) => ({
          id: match.id,
          bracketId,
          tournamentId,
          roundNumber: match.roundNumber,
          matchNumber: match.matchNumber,
          entryAId: match.entryAId,
          entryBId: match.entryBId,
          winnerEntryId: null,
          nextMatchId: match.nextMatchId,
          nextSlot: match.nextSlot,
          status: match.status,
          startedAt: null,
          completedAt: null,
        })),
      });

      // Complete the historical version chain.
      if (activeBracket) {
        await tx.tournamentBracket.update({
          where: { id: activeBracket.id },
          data: {
            supersededByBracketId: bracketId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          action: activeBracket
            ? "TOURNAMENT_BRACKET_REGENERATED"
            : "TOURNAMENT_BRACKET_GENERATED",
          targetType: "TOURNAMENT_BRACKET",
          targetId: bracketId,
          outcome: "SUCCESS",
          metadata: {
            version,
            previousVersion: activeBracket?.version ?? null,
            entryCount: eligibleEntries.length,
            roundCount,
            matchCount: matches.length,
            seedingMethod: SEEDING_METHOD,
            regenerationReason,
          },
        },
      });

      return {
        version: bracket.version,
        entryCount: bracket.entryCount,
        roundCount: bracket.roundCount,
        matchCount: matches.length,
        byeCount: matches.filter(
          (match) => match.status === "BYE",
        ).length,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}
