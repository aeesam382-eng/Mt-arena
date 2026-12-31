import "server-only";

import type { TournamentMatchResultStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import type {
  BracketLanguage,
  BracketMatchView,
  BracketRoundView,
  BracketSlot,
  TournamentBracketViewProps,
} from "@/components/tournaments/tournament-bracket-view";

type ReadTournamentBracketInput = {
  tournamentId: string;
  language: BracketLanguage;
};

type EntrySnapshot = {
  teamName: string | null;
  members: Array<{
    user: {
      displayName: string;
    };
  }>;
};

function getParticipantDisplayName(
  entry: EntrySnapshot,
  format: "SOLO" | "TEAM",
  language: BracketLanguage,
): string {
  const teamName = entry.teamName?.trim();

  const memberNames = entry.members
    .map((member) => member.user.displayName.trim())
    .filter(Boolean);

  if (format === "TEAM") {
    return (
      teamName ||
      memberNames.join(" · ") ||
      (language === "ar" ? "فريق" : "Team")
    );
  }

  return (
    memberNames[0] ||
    (language === "ar" ? "مشارك" : "Participant")
  );
}

function createSeedMap(
  snapshot: unknown,
): Map<string, number> {
  const seeds = new Map<string, number>();

  if (!Array.isArray(snapshot)) {
    throw new Error("TOURNAMENT_BRACKET_SEED_DATA_INVALID");
  }

  for (const item of snapshot) {
    if (
      item === null ||
      typeof item !== "object" ||
      Array.isArray(item)
    ) {
      throw new Error("TOURNAMENT_BRACKET_SEED_DATA_INVALID");
    }

    const record = item as Record<string, unknown>;

    if (
      typeof record.entryId !== "string" ||
      !Number.isInteger(record.seed) ||
      typeof record.seed !== "number" ||
      record.seed < 1
    ) {
      throw new Error("TOURNAMENT_BRACKET_SEED_DATA_INVALID");
    }

    if (seeds.has(record.entryId)) {
      throw new Error("TOURNAMENT_BRACKET_SEED_DATA_INVALID");
    }

    seeds.set(record.entryId, record.seed);
  }

  return seeds;
}

function createSlot(
  entryId: string | null,
  entry: EntrySnapshot | null,
  missingKind: "BYE" | "TBD",
  seeds: Map<string, number>,
  format: "SOLO" | "TEAM",
  language: BracketLanguage,
): BracketSlot {
  if (entryId === null) {
    return { kind: missingKind };
  }

  if (!entry) {
    throw new Error("TOURNAMENT_BRACKET_ENTRY_DATA_INVALID");
  }

  const seed = seeds.get(entryId);

  if (seed === undefined) {
    throw new Error("TOURNAMENT_BRACKET_SEED_DATA_INVALID");
  }

  return {
    kind: "ENTRY",
    participant: {
      seed,
      displayName: getParticipantDisplayName(
        entry,
        format,
        language,
      ),
    },
  };
}

export async function readTournamentBracket(
  input: ReadTournamentBracketInput,
): Promise<TournamentBracketViewProps | null> {
  const tournamentId = input.tournamentId.trim();

  if (!tournamentId) {
    throw new Error("INVALID_TOURNAMENT_BRACKET_SCOPE");
  }

  const language: BracketLanguage =
    input.language === "ar" ? "ar" : "en";

  // Read only the active bracket.
  // All required relations are selected together.
  // No writes, regeneration, or audit queries occur here.
  const bracket = await prisma.tournamentBracket.findFirst({
    where: {
      tournamentId,
      status: "ACTIVE",
    },
    select: {
      formatSnapshot: true,
      seedingSnapshot: true,

      matches: {
        orderBy: [
          { roundNumber: "asc" },
          { matchNumber: "asc" },
        ],

        select: {
          roundNumber: true,
          matchNumber: true,
          status: true,

          entryAId: true,
          entryBId: true,
          winnerEntryId: true,

          entryA: {
            select: {
              teamName: true,

              members: {
                where: {
                  status: "ACCEPTED",
                },

                orderBy: {
                  createdAt: "asc",
                },

                select: {
                  user: {
                    select: {
                      displayName: true,
                    },
                  },
                },
              },
            },
          },

          entryB: {
            select: {
              teamName: true,

              members: {
                where: {
                  status: "ACCEPTED",
                },

                orderBy: {
                  createdAt: "asc",
                },

                select: {
                  user: {
                    select: {
                      displayName: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  // No active bracket: the display component
  // will receive an empty rounds array.
  if (!bracket) {
    return null;
  }

  const seeds = createSeedMap(
    bracket.seedingSnapshot,
  );

  const roundsMap = new Map<number, BracketRoundView>();

  for (const match of bracket.matches) {
    let round = roundsMap.get(match.roundNumber);

    if (!round) {
      round = {
        roundNumber: match.roundNumber,
        matches: [],
      };

      roundsMap.set(match.roundNumber, round);
    }

    const missingKind =
      match.status === "BYE" ? "BYE" : "TBD";

    const slotA = createSlot(
      match.entryAId,
      match.entryA,
      missingKind,
      seeds,
      bracket.formatSnapshot,
      language,
    );

    const slotB = createSlot(
      match.entryBId,
      match.entryB,
      missingKind,
      seeds,
      bracket.formatSnapshot,
      language,
    );

    // A winner is displayed only when the match
    // is completed and its winner is one of its
    // two actual participants.
    let winnerSlot: "A" | "B" | null = null;

    if (
      match.status === "COMPLETED" &&
      match.winnerEntryId !== null
    ) {
      if (match.winnerEntryId === match.entryAId) {
        winnerSlot = "A";
      } else if (match.winnerEntryId === match.entryBId) {
        winnerSlot = "B";
      }
    }

    const matchView: BracketMatchView = {
      matchNumber: match.matchNumber,
      status: match.status,
      slotA,
      slotB,
      winnerSlot,
    };

    round.matches.push(matchView);
  }

  return {
    language,
    rounds: Array.from(roundsMap.values()),
  };
}

type AdminBracketParticipantSlot =
  | {
      kind: "ENTRY";
      participant: {
        entryId: string;
        seed: number;
        displayName: string;
      };
    }
  | { kind: "BYE" | "TBD" };

type AdminBracketResultView = {
  resultId: string;
  status: TournamentMatchResultStatus;
  winnerEntryId: string;
  winnerDisplayName: string;
  resolutionType: "NORMAL" | "WALKOVER" | "DISQUALIFICATION";
  resolutionReason: string | null;
  entryAPoints: number | null;
  entryBPoints: number | null;
  submittedAt: Date;
  decidedAt: Date | null;
};

export async function readTournamentBracketForAdmin(
  tournamentId: string,
  actorId: string,
) {
  const normalizedTournamentId = tournamentId.trim();
  const normalizedActorId = actorId.trim();

  if (!normalizedTournamentId || !normalizedActorId) {
    return null;
  }

  // Authorize before reading any administrative tournament data.
  // Platform ownership is an explicit bypass; otherwise the actor needs
  // the dedicated tournament-results permission.
  let authorized = false;
  try {
    const platformOwner = await prisma.platformOwner.findUnique({
      where: { singleton: true },
      select: { userId: true },
    });

    authorized =
      platformOwner?.userId === normalizedActorId ||
      await (async () => {
        const { hasAdminPermission } = await import("@/lib/admin-authorization");
        return hasAdminPermission(
          normalizedActorId,
          "tournaments.results.manage",
        );
      })();
  } catch {
    return null;
  }

  if (!authorized) {
    return null;
  }

  const tournament = await prisma.tournament.findUnique({
    where: { id: normalizedTournamentId },
    select: {
      id: true,
      champion: {
        select: {
          winnerEntryId: true,
          confirmedAt: true,
          winnerEntry: {
            select: {
              teamName: true,
              members: {
                where: { status: "ACCEPTED" },
                orderBy: { createdAt: "asc" },
                select: {
                  user: { select: { displayName: true } },
                },
              },
            },
          },
        },
      },
      brackets: {
        where: { status: "ACTIVE" },
        take: 1,
        select: {
          formatSnapshot: true,
          seedingSnapshot: true,
          matches: {
            orderBy: [
              { roundNumber: "asc" },
              { matchNumber: "asc" },
            ],
            select: {
              id: true,
              roundNumber: true,
              matchNumber: true,
              status: true,
              entryAId: true,
              entryBId: true,
              winnerEntryId: true,
              startedAt: true,
              completedAt: true,
              nextMatchId: true,
              nextSlot: true,
              entryA: {
                select: {
                  teamName: true,
                  members: {
                    where: { status: "ACCEPTED" },
                    orderBy: { createdAt: "asc" },
                    select: {
                      user: { select: { displayName: true } },
                    },
                  },
                },
              },
              entryB: {
                select: {
                  teamName: true,
                  members: {
                    where: { status: "ACCEPTED" },
                    orderBy: { createdAt: "asc" },
                    select: {
                      user: { select: { displayName: true } },
                    },
                  },
                },
              },
              results: {
                where: {
                  status: { in: ["PROPOSED", "APPROVED"] },
                },
                orderBy: { createdAt: "desc" },
                select: {
                  id: true,
                  status: true,
                  resolutionType: true,
                  resolutionReason: true,
                  winnerEntryId: true,
                  entryAPoints: true,
                  entryBPoints: true,
                  submittedAt: true,
                  decidedAt: true,
                  activeApprovalKey: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const bracket = tournament?.brackets[0];
  if (!tournament || !bracket) {
    return null;
  }

  const seeds = createSeedMap(bracket.seedingSnapshot);
  const roundsMap = new Map<number, {
    roundNumber: number;
    matches: Array<{
      id: string;
      roundNumber: number;
      matchNumber: number;
      status: string;
      slotA: AdminBracketParticipantSlot;
      slotB: AdminBracketParticipantSlot;
      winnerEntryId: string | null;
      winnerDisplayName: string | null;
      startedAt: Date | null;
      completedAt: Date | null;
      nextMatchId: string | null;
      nextSlot: number | null;
      proposedResult: AdminBracketResultView | null;
      approvedResult: AdminBracketResultView | null;
    }>;
  }>();

  for (const match of bracket.matches) {
    let round = roundsMap.get(match.roundNumber);
    if (!round) {
      round = { roundNumber: match.roundNumber, matches: [] };
      roundsMap.set(match.roundNumber, round);
    }

    const missingKind = match.status === "BYE" ? "BYE" : "TBD";
    const createAdminSlot = (
      entryId: string | null,
      entry: EntrySnapshot | null,
    ): AdminBracketParticipantSlot => {
      if (entryId === null) {
        return { kind: missingKind };
      }
      if (!entry) {
        throw new Error("TOURNAMENT_BRACKET_ENTRY_DATA_INVALID");
      }

      const seed = seeds.get(entryId);
      if (seed === undefined) {
        throw new Error("TOURNAMENT_BRACKET_SEED_DATA_INVALID");
      }

      return {
        kind: "ENTRY",
        participant: {
          entryId,
          seed,
          displayName: getParticipantDisplayName(
            entry,
            bracket.formatSnapshot,
            "en",
          ),
        },
      };
    };

    const slotA = createAdminSlot(match.entryAId, match.entryA);
    const slotB = createAdminSlot(match.entryBId, match.entryB);
    const winnerEntry =
      match.winnerEntryId === match.entryAId && match.entryAId !== null
        ? match.entryA
        : match.winnerEntryId === match.entryBId && match.entryBId !== null
          ? match.entryB
          : null;
    const validWinnerEntryId =
      winnerEntry === null ? null : match.winnerEntryId;

    const mapResult = (
      result: (typeof match.results)[number] | undefined,
    ): AdminBracketResultView | null => {
      if (!result) return null;
      const winnerParticipant =
        result.winnerEntryId === match.entryAId && match.entryA
          ? match.entryA
          : result.winnerEntryId === match.entryBId && match.entryB
            ? match.entryB
            : null;
      if (!winnerParticipant) return null;

      return {
        resultId: result.id,
        status: result.status,
        winnerEntryId: result.winnerEntryId,
        winnerDisplayName: getParticipantDisplayName(
          winnerParticipant,
          bracket.formatSnapshot,
          "en",
        ),
        resolutionType: result.resolutionType,
        resolutionReason: result.resolutionReason,
        entryAPoints: result.entryAPoints,
        entryBPoints: result.entryBPoints,
        submittedAt: result.submittedAt,
        decidedAt: result.decidedAt,
      };
    };

    const proposedResult = mapResult(
      match.results.find((result) => result.status === "PROPOSED"),
    );
    const approvedResult = mapResult(
      match.results.find(
        (result) =>
          result.status === "APPROVED" &&
          result.activeApprovalKey === "ACTIVE",
      ),
    );

    round.matches.push({
      id: match.id,
      roundNumber: match.roundNumber,
      matchNumber: match.matchNumber,
      status: match.status,
      slotA,
      slotB,
      winnerEntryId: validWinnerEntryId,
      winnerDisplayName: winnerEntry
        ? getParticipantDisplayName(
            winnerEntry,
            bracket.formatSnapshot,
            "en",
          )
        : null,
      startedAt: match.startedAt,
      completedAt: match.completedAt,
      nextMatchId: match.nextMatchId,
      nextSlot: match.nextSlot,
      proposedResult,
      approvedResult,
    });
  }

  const champion = tournament.champion
    ? {
        winnerEntryId: tournament.champion.winnerEntryId,
        winnerDisplayName: getParticipantDisplayName(
          tournament.champion.winnerEntry,
          bracket.formatSnapshot,
          "en",
        ),
        confirmedAt: tournament.champion.confirmedAt,
      }
    : null;

  return {
    tournamentId: tournament.id,
    rounds: Array.from(roundsMap.values()),
    champion,
  };
}

