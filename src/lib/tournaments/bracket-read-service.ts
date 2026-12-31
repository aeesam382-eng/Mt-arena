import "server-only";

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
