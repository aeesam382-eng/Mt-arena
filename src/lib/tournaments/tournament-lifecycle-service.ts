import { Prisma } from "@prisma/client";
import { hasAdminPermission } from "@/lib/admin-authorization";
import { prisma } from "@/lib/prisma";

type TournamentLifecycleScope = {
  tournamentId: string;
  actorUserId: string;
  now?: Date;
};

type LifecycleTransaction = Prisma.TransactionClient;

const LIFECYCLE_ERRORS = new Set([
  "INVALID_TOURNAMENT_LIFECYCLE_SCOPE",
  "INVALID_TOURNAMENT_LIFECYCLE_TIME",
  "TOURNAMENT_ADMIN_PERMISSION_REQUIRED",
  "TOURNAMENT_LIFECYCLE_AUTHORIZATION_CHECK_FAILED",
  "TOURNAMENT_NOT_FOUND",
  "TOURNAMENT_COMMUNITY_NOT_ACTIVE",
  "TOURNAMENT_DATE_ORDER_INVALID",
  "TOURNAMENT_PUBLICATION_DATES_MUST_BE_FUTURE",
  "TOURNAMENT_NOT_PUBLISHED",
  "TOURNAMENT_REGISTRATION_NOT_OPENABLE",
  "TOURNAMENT_REGISTRATION_NOT_CLOSABLE",
  "TOURNAMENT_REGISTRATION_NOT_DUE_OR_FULL",
  "TOURNAMENT_START_NOT_DUE",
  "TOURNAMENT_REGISTERED_ENTRIES_INSUFFICIENT",
  "TOURNAMENT_ACTIVE_BRACKET_REQUIRED",
  "TOURNAMENT_BRACKET_ENTRIES_MISMATCH",
  "TOURNAMENT_BRACKET_MATCHES_NOT_READY",
  "TOURNAMENT_CHAMPION_REQUIRED",
  "TOURNAMENT_CHAMPION_ALREADY_EXISTS",
  "TOURNAMENT_LIFECYCLE_CONFLICT",
  "TOURNAMENT_LIFECYCLE_OPERATION_FAILED",
]);

function lifecycleError(code: string): Error {
  return new Error(LIFECYCLE_ERRORS.has(code) ? code : "TOURNAMENT_LIFECYCLE_OPERATION_FAILED");
}

function normalizeScope(input: TournamentLifecycleScope): {
  tournamentId: string;
  actorUserId: string;
  now: Date;
} {
  const tournamentId = typeof input.tournamentId === "string" ? input.tournamentId.trim() : "";
  const actorUserId = typeof input.actorUserId === "string" ? input.actorUserId.trim() : "";

  if (!tournamentId || !actorUserId) {
    throw lifecycleError("INVALID_TOURNAMENT_LIFECYCLE_SCOPE");
  }

  const now = input.now === undefined ? new Date() : input.now;
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw lifecycleError("INVALID_TOURNAMENT_LIFECYCLE_TIME");
  }

  return { tournamentId, actorUserId, now };
}

async function assertLifecyclePermission(actorUserId: string): Promise<void> {
  try {
    if (!await hasAdminPermission(actorUserId, "admin.access")) {
      throw lifecycleError("TOURNAMENT_ADMIN_PERMISSION_REQUIRED");
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "TOURNAMENT_ADMIN_PERMISSION_REQUIRED"
    ) {
      throw error;
    }
    throw lifecycleError("TOURNAMENT_LIFECYCLE_AUTHORIZATION_CHECK_FAILED");
  }
}

async function lockTournament(
  transaction: LifecycleTransaction,
  tournamentId: string,
) {
  const rows = await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Tournament" WHERE "id" = ${tournamentId} FOR UPDATE
  `;
  if (rows.length !== 1) {
    throw lifecycleError("TOURNAMENT_NOT_FOUND");
  }
}

function assertDateOrder(tournament: {
  registrationOpensAt: Date | null;
  registrationClosesAt: Date;
  startsAt: Date;
  endsAt: Date | null;
}): void {
  if (
    (tournament.registrationOpensAt !== null &&
      tournament.registrationOpensAt >= tournament.registrationClosesAt) ||
    tournament.registrationClosesAt >= tournament.startsAt ||
    (tournament.endsAt !== null && tournament.startsAt >= tournament.endsAt)
  ) {
    throw lifecycleError("TOURNAMENT_DATE_ORDER_INVALID");
  }
}

async function withLifecycleTransaction<T>(
  scope: { tournamentId: string; actorUserId: string; now: Date },
  operation: (transaction: LifecycleTransaction) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(async (transaction) => {
      await lockTournament(transaction, scope.tournamentId);
      return operation(transaction);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Error && LIFECYCLE_ERRORS.has(error.message)) {
      throw error;
    }
    throw lifecycleError("TOURNAMENT_LIFECYCLE_OPERATION_FAILED");
  }
}

export async function publishTournament(input: TournamentLifecycleScope) {
  const scope = normalizeScope(input);
  await assertLifecyclePermission(scope.actorUserId);

  return withLifecycleTransaction(scope, async (transaction) => {
    const tournament = await transaction.tournament.findUnique({
      where: { id: scope.tournamentId },
      select: {
        id: true,
        status: true,
        publishedAt: true,
        communityId: true,
        registrationOpensAt: true,
        registrationClosesAt: true,
        startsAt: true,
        endsAt: true,
      },
    });
    if (!tournament) throw lifecycleError("TOURNAMENT_NOT_FOUND");
    if (tournament.status !== "DRAFT" || tournament.publishedAt !== null) {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    const community = await transaction.community.findUnique({
      where: { id: tournament.communityId },
      select: { isEnabled: true, game: { select: { isEnabled: true } } },
    });
    if (!community?.isEnabled || !community.game.isEnabled) {
      throw lifecycleError("TOURNAMENT_COMMUNITY_NOT_ACTIVE");
    }

    assertDateOrder(tournament);
    if (
      tournament.registrationClosesAt <= scope.now ||
      tournament.startsAt <= scope.now
    ) {
      throw lifecycleError("TOURNAMENT_PUBLICATION_DATES_MUST_BE_FUTURE");
    }

    const changed = await transaction.tournament.updateMany({
      where: {
        id: tournament.id,
        status: "DRAFT",
        publishedAt: null,
      },
      data: { status: "PUBLISHED", publishedAt: scope.now },
    });
    if (changed.count !== 1) {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    return { tournamentId: tournament.id, status: "PUBLISHED", publishedAt: scope.now };
  });
}

export async function openTournamentRegistration(input: TournamentLifecycleScope) {
  const scope = normalizeScope(input);
  await assertLifecyclePermission(scope.actorUserId);

  return withLifecycleTransaction(scope, async (transaction) => {
    const tournament = await transaction.tournament.findUnique({
      where: { id: scope.tournamentId },
      select: {
        id: true,
        status: true,
        publishedAt: true,
        registrationOpensAt: true,
        registrationClosesAt: true,
      },
    });
    if (!tournament) throw lifecycleError("TOURNAMENT_NOT_FOUND");
    if (
      tournament.status !== "PUBLISHED" ||
      tournament.publishedAt === null ||
      (tournament.registrationOpensAt !== null &&
        tournament.registrationOpensAt > scope.now) ||
      tournament.registrationClosesAt <= scope.now
    ) {
      throw lifecycleError("TOURNAMENT_REGISTRATION_NOT_OPENABLE");
    }

    const changed = await transaction.tournament.updateMany({
      where: {
        id: tournament.id,
        status: "PUBLISHED",
        publishedAt: { not: null },
      },
      data: { status: "REGISTRATION_OPEN" },
    });
    if (changed.count !== 1) {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    return { tournamentId: tournament.id, status: "REGISTRATION_OPEN" };
  });
}

export async function closeTournamentRegistration(input: TournamentLifecycleScope) {
  const scope = normalizeScope(input);
  await assertLifecyclePermission(scope.actorUserId);

  return withLifecycleTransaction(scope, async (transaction) => {
    const tournament = await transaction.tournament.findUnique({
      where: { id: scope.tournamentId },
      select: {
        id: true,
        status: true,
        registrationClosesAt: true,
        capacity: true,
      },
    });
    if (!tournament) throw lifecycleError("TOURNAMENT_NOT_FOUND");
    if (tournament.status !== "PUBLISHED" && tournament.status !== "REGISTRATION_OPEN") {
      throw lifecycleError("TOURNAMENT_REGISTRATION_NOT_CLOSABLE");
    }

    const registeredEntries = await transaction.tournamentEntry.count({
      where: { tournamentId: tournament.id, status: "REGISTERED" },
    });
    if (tournament.registrationClosesAt > scope.now && registeredEntries < tournament.capacity) {
      throw lifecycleError("TOURNAMENT_REGISTRATION_NOT_DUE_OR_FULL");
    }

    const changed = await transaction.tournament.updateMany({
      where: {
        id: tournament.id,
        status: { in: ["PUBLISHED", "REGISTRATION_OPEN"] },
      },
      data: { status: "REGISTRATION_CLOSED" },
    });
    if (changed.count !== 1) {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    return {
      tournamentId: tournament.id,
      status: "REGISTRATION_CLOSED",
      registeredEntries,
    };
  });
}

export async function startTournamentLifecycleInTransaction(
  transaction: LifecycleTransaction,
  scope: { tournamentId: string; actorUserId: string; now: Date },
) {
    const tournament = await transaction.tournament.findUnique({
      where: { id: scope.tournamentId },
      select: {
        id: true,
        status: true,
        startsAt: true,
        format: true,
      },
    });
    if (!tournament) throw lifecycleError("TOURNAMENT_NOT_FOUND");
    if (tournament.status !== "REGISTRATION_CLOSED") {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }
    if (tournament.startsAt > scope.now) {
      throw lifecycleError("TOURNAMENT_START_NOT_DUE");
    }

    const registeredEntries = await transaction.tournamentEntry.count({
      where: { tournamentId: tournament.id, status: "REGISTERED" },
    });
    if (registeredEntries < 2) {
      throw lifecycleError("TOURNAMENT_REGISTERED_ENTRIES_INSUFFICIENT");
    }

    const activeBrackets = await transaction.tournamentBracket.findMany({
      where: { tournamentId: tournament.id, status: "ACTIVE" },
      select: {
        id: true,
        formatSnapshot: true,
        entryCount: true,
        roundCount: true,
      },
    });
    if (activeBrackets.length !== 1) {
      throw lifecycleError("TOURNAMENT_ACTIVE_BRACKET_REQUIRED");
    }

    const bracket = activeBrackets[0];
    if (
      bracket.entryCount !== registeredEntries ||
      bracket.formatSnapshot !== tournament.format
    ) {
      throw lifecycleError("TOURNAMENT_BRACKET_ENTRIES_MISMATCH");
    }

    const expectedRoundCount = Math.ceil(Math.log2(registeredEntries));
    const bracketSize = 2 ** expectedRoundCount;
    if (bracket.roundCount !== expectedRoundCount) {
      throw lifecycleError("TOURNAMENT_BRACKET_MATCHES_NOT_READY");
    }

    const matches = await transaction.tournamentMatch.findMany({
      where: { bracketId: bracket.id, tournamentId: tournament.id },
      select: {
        id: true,
        roundNumber: true,
        matchNumber: true,
        entryAId: true,
        entryBId: true,
        winnerEntryId: true,
        status: true,
        startedAt: true,
        completedAt: true,
      },
      orderBy: [{ roundNumber: "asc" }, { matchNumber: "asc" }],
    });

    if (matches.length !== bracketSize - 1) {
      throw lifecycleError("TOURNAMENT_BRACKET_MATCHES_NOT_READY");
    }

    for (let roundNumber = 1; roundNumber <= expectedRoundCount; roundNumber += 1) {
      const roundMatches = matches.filter((match) => match.roundNumber === roundNumber);
      const expectedMatches = bracketSize / (2 ** roundNumber);
      if (roundMatches.length !== expectedMatches) {
        throw lifecycleError("TOURNAMENT_BRACKET_MATCHES_NOT_READY");
      }

      for (const match of roundMatches) {
        const hasEntryA = match.entryAId !== null;
        const hasEntryB = match.entryBId !== null;
        const hasStartedOrCompleted =
          match.startedAt !== null ||
          match.completedAt !== null ||
          match.winnerEntryId !== null;

        if (hasStartedOrCompleted) {
          throw lifecycleError("TOURNAMENT_BRACKET_MATCHES_NOT_READY");
        }

        if (roundNumber === 1) {
          const validScheduled = match.status === "SCHEDULED" && hasEntryA && hasEntryB;
          const validBye = match.status === "BYE" && hasEntryA !== hasEntryB;
          if (!validScheduled && !validBye) {
            throw lifecycleError("TOURNAMENT_BRACKET_MATCHES_NOT_READY");
          }
        } else if (match.status !== "SCHEDULED") {
          throw lifecycleError("TOURNAMENT_BRACKET_MATCHES_NOT_READY");
        }
      }
    }

    const changed = await transaction.tournament.updateMany({
      where: { id: tournament.id, status: "REGISTRATION_CLOSED" },
      data: { status: "IN_PROGRESS" },
    });
    if (changed.count !== 1) {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    return {
      tournamentId: tournament.id,
      status: "IN_PROGRESS",
      registeredEntries,
      bracketId: bracket.id,
    };
}

export async function startTournamentLifecycle(input: TournamentLifecycleScope) {
  const scope = normalizeScope(input);
  await assertLifecyclePermission(scope.actorUserId);

  return withLifecycleTransaction(scope, (transaction) =>
    startTournamentLifecycleInTransaction(transaction, scope),
  );
}

export async function completeTournament(input: TournamentLifecycleScope) {
  const scope = normalizeScope(input);
  await assertLifecyclePermission(scope.actorUserId);

  return withLifecycleTransaction(scope, async (transaction) => {
    const tournament = await transaction.tournament.findUnique({
      where: { id: scope.tournamentId },
      select: { id: true, status: true },
    });
    if (!tournament) throw lifecycleError("TOURNAMENT_NOT_FOUND");
    if (tournament.status !== "IN_PROGRESS") {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    const champion = await transaction.tournamentChampion.findUnique({
      where: { tournamentId: tournament.id },
      select: { id: true },
    });
    if (!champion) throw lifecycleError("TOURNAMENT_CHAMPION_REQUIRED");

    const changed = await transaction.tournament.updateMany({
      where: { id: tournament.id, status: "IN_PROGRESS" },
      data: { status: "COMPLETED" },
    });
    if (changed.count !== 1) {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    return { tournamentId: tournament.id, status: "COMPLETED" };
  });
}

export async function cancelTournament(input: TournamentLifecycleScope) {
  const scope = normalizeScope(input);
  await assertLifecyclePermission(scope.actorUserId);

  return withLifecycleTransaction(scope, async (transaction) => {
    const tournament = await transaction.tournament.findUnique({
      where: { id: scope.tournamentId },
      select: { id: true, status: true },
    });
    if (!tournament) throw lifecycleError("TOURNAMENT_NOT_FOUND");
    if (tournament.status === "COMPLETED" || tournament.status === "CANCELLED") {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    const champion = await transaction.tournamentChampion.findUnique({
      where: { tournamentId: tournament.id },
      select: { id: true },
    });
    if (champion) throw lifecycleError("TOURNAMENT_CHAMPION_ALREADY_EXISTS");

    const changed = await transaction.tournament.updateMany({
      where: {
        id: tournament.id,
        status: { notIn: ["COMPLETED", "CANCELLED"] },
      },
      data: { status: "CANCELLED" },
    });
    if (changed.count !== 1) {
      throw lifecycleError("TOURNAMENT_LIFECYCLE_CONFLICT");
    }

    return { tournamentId: tournament.id, status: "CANCELLED" };
  });
}
