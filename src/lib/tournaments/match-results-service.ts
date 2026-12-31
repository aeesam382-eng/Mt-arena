import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { hasAdminPermission } from "@/lib/admin-authorization";
import { prisma } from "@/lib/prisma";

const RESULTS_PERMISSION = "tournaments.results.manage";
const MAX_REASON_LENGTH = 500;
const MAX_EVIDENCE_LENGTH = 4000;

type Transaction = Prisma.TransactionClient;
type ResolutionType = "NORMAL" | "WALKOVER" | "DISQUALIFICATION";

type MatchScope = {
  id: string;
  tournamentId: string;
};

type ResultPayload = {
  winnerEntryId: string;
  resolutionType: ResolutionType;
  resolutionReason?: string | null;
  entryAPoints?: number | null;
  entryBPoints?: number | null;
  evidenceReference?: string | null;
};

type StartTournamentMatchInput = {
  matchId: string;
  actorUserId: string;
};

type SubmitTournamentMatchResultInput = ResultPayload & {
  matchId: string;
  actorUserId: string;
};

type DecideTournamentMatchResultInput = {
  resultId: string;
  actorUserId: string;
  reason?: string;
};

type CorrectTournamentMatchResultInput = ResultPayload & {
  resultId: string;
  actorUserId: string;
  correctionReason: string;
};

function cleanRequiredReason(value: string | undefined, code: string): string {
  const reason = value?.trim() ?? "";
  if (!reason) throw new Error(code);
  if (reason.length > MAX_REASON_LENGTH) throw new Error("TOURNAMENT_RESULT_REASON_TOO_LONG");
  return reason;
}

function cleanOptionalText(value: string | null | undefined, maxLength: number, code: string): string | null {
  const cleaned = value?.trim() ?? "";
  if (cleaned.length > maxLength) throw new Error(code);
  return cleaned || null;
}

function normalizePayload(input: ResultPayload) {
  if (
    input.resolutionType !== "NORMAL" &&
    input.resolutionType !== "WALKOVER" &&
    input.resolutionType !== "DISQUALIFICATION"
  ) {
    throw new Error("INVALID_TOURNAMENT_RESULT_RESOLUTION_TYPE");
  }

  const winnerEntryId = input.winnerEntryId.trim();
  if (!winnerEntryId) throw new Error("INVALID_TOURNAMENT_RESULT_WINNER");

  const hasAPoints = input.entryAPoints !== undefined && input.entryAPoints !== null;
  const hasBPoints = input.entryBPoints !== undefined && input.entryBPoints !== null;
  if (hasAPoints !== hasBPoints) throw new Error("TOURNAMENT_RESULT_POINTS_MUST_BE_PAIRED");

  const entryAPoints = hasAPoints ? input.entryAPoints : null;
  const entryBPoints = hasBPoints ? input.entryBPoints : null;
  for (const points of [entryAPoints, entryBPoints]) {
    if (points !== null && (!Number.isSafeInteger(points) || points < 0)) {
      throw new Error("INVALID_TOURNAMENT_RESULT_POINTS");
    }
  }

  const resolutionReason = cleanOptionalText(
    input.resolutionReason,
    MAX_REASON_LENGTH,
    "TOURNAMENT_RESULT_REASON_TOO_LONG",
  );
  if (input.resolutionType !== "NORMAL" && !resolutionReason) {
    throw new Error("TOURNAMENT_RESULT_RESOLUTION_REASON_REQUIRED");
  }

  const evidenceReference = cleanOptionalText(
    input.evidenceReference,
    MAX_EVIDENCE_LENGTH,
    "TOURNAMENT_RESULT_EVIDENCE_TOO_LONG",
  );

  return {
    winnerEntryId,
    resolutionType: input.resolutionType,
    resolutionReason,
    entryAPoints,
    entryBPoints,
    evidenceReference,
  };
}

async function assertResultsPermission(actorUserId: string): Promise<void> {
  try {
    const owner = await prisma.platformOwner.findUnique({
      where: { singleton: true },
      select: { userId: true },
    });
    if (owner?.userId === actorUserId) return;
    if (await hasAdminPermission(actorUserId, RESULTS_PERMISSION)) return;
    throw new Error("TOURNAMENT_RESULTS_PERMISSION_DENIED");
  } catch (error) {
    if (error instanceof Error && error.message === "TOURNAMENT_RESULTS_PERMISSION_DENIED") {
      throw error;
    }
    throw new Error("TOURNAMENT_RESULTS_AUTHORIZATION_CHECK_FAILED");
  }
}

function normalizeScope(id: string, actorUserId: string) {
  const normalizedId = id.trim();
  const normalizedActorId = actorUserId.trim();
  if (!normalizedId || !normalizedActorId) {
    throw new Error("INVALID_TOURNAMENT_RESULTS_SCOPE");
  }
  return { id: normalizedId, actorUserId: normalizedActorId };
}

async function findMatchScope(matchId: string): Promise<MatchScope> {
  const match = await prisma.tournamentMatch.findUnique({
    where: { id: matchId },
    select: { id: true, tournamentId: true },
  });
  if (!match) throw new Error("TOURNAMENT_MATCH_NOT_FOUND");
  return match;
}

async function findResultScope(resultId: string): Promise<MatchScope> {
  const result = await prisma.tournamentMatchResult.findUnique({
    where: { id: resultId },
    select: { matchId: true, tournamentId: true },
  });
  if (!result) throw new Error("TOURNAMENT_MATCH_RESULT_NOT_FOUND");
  return { id: result.matchId, tournamentId: result.tournamentId };
}

async function lockTournament(transaction: Transaction, tournamentId: string): Promise<void> {
  const rows = await transaction.$queryRawUnsafe<Array<{ id: string }>>(
    'SELECT "id" FROM "Tournament" WHERE "id" = $1 FOR UPDATE',
    tournamentId,
  );
  if (rows.length !== 1) throw new Error("TOURNAMENT_NOT_FOUND");
}

async function lockMatches(transaction: Transaction, matchIds: Array<string | null>): Promise<void> {
  const ids = [...new Set(matchIds.filter((id): id is string => Boolean(id)))].sort();
  if (ids.length === 0) return;
  const rows = await transaction.$queryRawUnsafe<Array<{ id: string }>>(
    'SELECT "id" FROM "TournamentMatch" WHERE "id" = ANY($1::text[]) ORDER BY "id" FOR UPDATE',
    ids,
  );
  if (rows.length !== ids.length) throw new Error("TOURNAMENT_MATCH_NOT_FOUND");
}

async function lockResult(transaction: Transaction, resultId: string): Promise<void> {
  const rows = await transaction.$queryRawUnsafe<Array<{ id: string }>>(
    'SELECT "id" FROM "tournament_match_results" WHERE "id" = $1 FOR UPDATE',
    resultId,
  );
  if (rows.length !== 1) throw new Error("TOURNAMENT_MATCH_RESULT_NOT_FOUND");
}

async function appendAudit(
  transaction: Transaction,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Prisma.InputJsonObject,
): Promise<void> {
  await transaction.auditLog.create({
    data: {
      actorUserId,
      action,
      targetType,
      targetId,
      outcome: "SUCCESS",
      metadata,
    },
  });
}

function assertWinnerIsMatchEntry(
  winnerEntryId: string,
  entryAId: string | null,
  entryBId: string | null,
): void {
  if (winnerEntryId !== entryAId && winnerEntryId !== entryBId) {
    throw new Error("TOURNAMENT_RESULT_WINNER_NOT_IN_MATCH");
  }
}

function assertWinningScore(
  resolutionType: ResolutionType,
  winnerEntryId: string,
  entryAId: string | null,
  entryBId: string | null,
  entryAPoints: number | null,
  entryBPoints: number | null,
): void {
  if (resolutionType !== "NORMAL" || entryAPoints === null || entryBPoints === null) return;
  const winnerPoints = winnerEntryId === entryAId ? entryAPoints : entryBPoints;
  const loserPoints = winnerEntryId === entryAId ? entryBPoints : entryAPoints;
  if (winnerPoints <= loserPoints) throw new Error("TOURNAMENT_RESULT_WINNER_MUST_HAVE_HIGHER_SCORE");
}

async function advanceWinner(
  transaction: Transaction,
  match: {
    id: string;
    tournamentId: string;
    bracketId: string;
    nextMatchId: string | null;
    nextSlot: number | null;
  },
  winnerEntryId: string,
): Promise<void> {
  if (match.nextMatchId === null) {
    if (match.nextSlot !== null) throw new Error("TOURNAMENT_BRACKET_NEXT_SLOT_INVALID");
    return;
  }
  if (match.nextSlot !== 1 && match.nextSlot !== 2) {
    throw new Error("TOURNAMENT_BRACKET_NEXT_SLOT_INVALID");
  }

  const nextMatch = await transaction.tournamentMatch.findUnique({
    where: { id: match.nextMatchId },
    select: {
      id: true,
      tournamentId: true,
      bracketId: true,
      entryAId: true,
      entryBId: true,
      startedAt: true,
      completedAt: true,
      status: true,
    },
  });
  if (
    !nextMatch ||
    nextMatch.tournamentId !== match.tournamentId ||
    nextMatch.bracketId !== match.bracketId
  ) {
    throw new Error("TOURNAMENT_BRACKET_NEXT_MATCH_INVALID");
  }
  if (
    nextMatch.startedAt !== null ||
    nextMatch.completedAt !== null ||
    nextMatch.status === "IN_PROGRESS" ||
    nextMatch.status === "COMPLETED"
  ) {
    throw new Error("TOURNAMENT_NEXT_MATCH_ALREADY_STARTED");
  }

  const currentSlot = match.nextSlot === 1 ? nextMatch.entryAId : nextMatch.entryBId;
  if (currentSlot !== null && currentSlot !== winnerEntryId) {
    throw new Error("TOURNAMENT_BRACKET_NEXT_SLOT_CONFLICT");
  }

  const changed = await transaction.tournamentMatch.updateMany({
    where: {
      id: nextMatch.id,
      tournamentId: match.tournamentId,
      bracketId: match.bracketId,
      ...(match.nextSlot === 1 ? { entryAId: currentSlot } : { entryBId: currentSlot }),
      startedAt: null,
      completedAt: null,
      status: { notIn: ["IN_PROGRESS", "COMPLETED"] },
    },
    data: match.nextSlot === 1 ? { entryAId: winnerEntryId } : { entryBId: winnerEntryId },
  });
  if (changed.count !== 1) throw new Error("TOURNAMENT_BRACKET_NEXT_SLOT_CONFLICT");
}

export async function startTournamentMatch(input: StartTournamentMatchInput) {
  const scope = normalizeScope(input.matchId, input.actorUserId);
  await assertResultsPermission(scope.actorUserId);
  const matchScope = await findMatchScope(scope.id);

  return prisma.$transaction(async (transaction) => {
    await lockTournament(transaction, matchScope.tournamentId);
    await lockMatches(transaction, [matchScope.id]);

    const match = await transaction.tournamentMatch.findUnique({
      where: { id: matchScope.id },
      select: {
        id: true,
        tournamentId: true,
        status: true,
        entryAId: true,
        entryBId: true,
        startedAt: true,
        completedAt: true,
        winnerEntryId: true,
      },
    });
    if (!match) throw new Error("TOURNAMENT_MATCH_NOT_FOUND");
    if (match.status === "BYE") throw new Error("TOURNAMENT_MATCH_BYE_CANNOT_START");
    if (!match.entryAId || !match.entryBId) throw new Error("TOURNAMENT_MATCH_NOT_READY");
    if (match.status === "COMPLETED" || match.completedAt || match.winnerEntryId) {
      throw new Error("TOURNAMENT_MATCH_ALREADY_COMPLETED");
    }
    if (match.status !== "SCHEDULED" || match.startedAt) {
      throw new Error("TOURNAMENT_MATCH_ALREADY_STARTED");
    }

    const now = new Date();
    const changed = await transaction.tournamentMatch.updateMany({
      where: { id: match.id, status: "SCHEDULED", startedAt: null, completedAt: null },
      data: { status: "IN_PROGRESS", startedAt: now },
    });
    if (changed.count !== 1) throw new Error("TOURNAMENT_MATCH_START_CONFLICT");

    await appendAudit(
      transaction,
      scope.actorUserId,
      "TOURNAMENT_MATCH_STARTED",
      "TOURNAMENT_MATCH",
      match.id,
      { tournamentId: match.tournamentId },
    );
    return { matchId: match.id, status: "IN_PROGRESS", startedAt: now };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function submitTournamentMatchResult(input: SubmitTournamentMatchResultInput) {
  const scope = normalizeScope(input.matchId, input.actorUserId);
  const payload = normalizePayload(input);
  await assertResultsPermission(scope.actorUserId);
  const matchScope = await findMatchScope(scope.id);

  return prisma.$transaction(async (transaction) => {
    await lockTournament(transaction, matchScope.tournamentId);
    await lockMatches(transaction, [matchScope.id]);

    const match = await transaction.tournamentMatch.findUnique({
      where: { id: matchScope.id },
      select: {
        id: true,
        tournamentId: true,
        status: true,
        entryAId: true,
        entryBId: true,
        startedAt: true,
        completedAt: true,
        winnerEntryId: true,
      },
    });
    if (!match) throw new Error("TOURNAMENT_MATCH_NOT_FOUND");
    if (match.status === "BYE") throw new Error("TOURNAMENT_MATCH_BYE_CANNOT_ACCEPT_RESULT");
    if (!match.entryAId || !match.entryBId) throw new Error("TOURNAMENT_MATCH_NOT_READY");
    if (match.status !== "IN_PROGRESS" || !match.startedAt || match.completedAt || match.winnerEntryId) {
      throw new Error("TOURNAMENT_MATCH_NOT_IN_PROGRESS");
    }

    assertWinnerIsMatchEntry(payload.winnerEntryId, match.entryAId, match.entryBId);
    assertWinningScore(
      payload.resolutionType,
      payload.winnerEntryId,
      match.entryAId,
      match.entryBId,
      payload.entryAPoints,
      payload.entryBPoints,
    );

    const pending = await transaction.tournamentMatchResult.findFirst({
      where: { matchId: match.id, status: "PROPOSED" },
      select: { id: true },
    });
    if (pending) throw new Error("TOURNAMENT_MATCH_RESULT_ALREADY_PENDING");

    const result = await transaction.tournamentMatchResult.create({
      data: {
        id: randomUUID(),
        tournamentId: match.tournamentId,
        matchId: match.id,
        status: "PROPOSED",
        resolutionType: payload.resolutionType,
        resolutionReason: payload.resolutionReason,
        winnerEntryId: payload.winnerEntryId,
        entryAPoints: payload.entryAPoints,
        entryBPoints: payload.entryBPoints,
        evidenceReference: payload.evidenceReference,
        submittedByUserId: scope.actorUserId,
        activeApprovalKey: null,
      },
      select: { id: true, status: true, submittedAt: true },
    });

    await appendAudit(
      transaction,
      scope.actorUserId,
      "TOURNAMENT_MATCH_RESULT_SUBMITTED",
      "TOURNAMENT_MATCH_RESULT",
      result.id,
      {
        tournamentId: match.tournamentId,
        matchId: match.id,
        resolutionType: payload.resolutionType,
        winnerEntryId: payload.winnerEntryId,
        entryAPoints: payload.entryAPoints,
        entryBPoints: payload.entryBPoints,
      },
    );
    return { resultId: result.id, status: result.status, submittedAt: result.submittedAt };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function approveTournamentMatchResult(input: DecideTournamentMatchResultInput) {
  const scope = normalizeScope(input.resultId, input.actorUserId);
  await assertResultsPermission(scope.actorUserId);
  const resultScope = await findResultScope(scope.id);

  return prisma.$transaction(async (transaction) => {
    await lockTournament(transaction, resultScope.tournamentId);
    await lockMatches(transaction, [resultScope.id]);
    await lockResult(transaction, scope.id);

    const result = await transaction.tournamentMatchResult.findUnique({
      where: { id: scope.id },
      select: {
        id: true,
        tournamentId: true,
        matchId: true,
        status: true,
        winnerEntryId: true,
        activeApprovalKey: true,
      },
    });
    if (!result || result.tournamentId !== resultScope.tournamentId) {
      throw new Error("TOURNAMENT_MATCH_RESULT_NOT_FOUND");
    }
    if (result.status !== "PROPOSED") throw new Error("TOURNAMENT_MATCH_RESULT_NOT_PROPOSED");

    const match = await transaction.tournamentMatch.findUnique({
      where: { id: result.matchId },
      select: {
        id: true,
        tournamentId: true,
        bracketId: true,
        entryAId: true,
        entryBId: true,
        status: true,
        startedAt: true,
        completedAt: true,
        winnerEntryId: true,
        nextMatchId: true,
        nextSlot: true,
      },
    });
    if (!match || match.tournamentId !== result.tournamentId) {
      throw new Error("TOURNAMENT_MATCH_NOT_FOUND");
    }
    if (match.status !== "IN_PROGRESS" || !match.startedAt || match.completedAt || match.winnerEntryId) {
      throw new Error("TOURNAMENT_MATCH_NOT_IN_PROGRESS");
    }
    assertWinnerIsMatchEntry(result.winnerEntryId, match.entryAId, match.entryBId);

    await lockMatches(transaction, [match.nextMatchId]);
    const now = new Date();
    const approved = await transaction.tournamentMatchResult.updateMany({
      where: { id: result.id, status: "PROPOSED", activeApprovalKey: null },
      data: {
        status: "APPROVED",
        activeApprovalKey: "ACTIVE",
        decidedByUserId: scope.actorUserId,
        decidedAt: now,
      },
    });
    if (approved.count !== 1) throw new Error("TOURNAMENT_MATCH_RESULT_DECISION_CONFLICT");

    const completed = await transaction.tournamentMatch.updateMany({
      where: { id: match.id, status: "IN_PROGRESS", winnerEntryId: null, completedAt: null },
      data: { winnerEntryId: result.winnerEntryId, status: "COMPLETED", completedAt: now },
    });
    if (completed.count !== 1) throw new Error("TOURNAMENT_MATCH_COMPLETION_CONFLICT");

    await advanceWinner(transaction, match, result.winnerEntryId);
    if (match.nextMatchId === null) {
      await transaction.tournamentChampion.create({
        data: {
          id: randomUUID(),
          tournamentId: match.tournamentId,
          resultId: result.id,
          winnerEntryId: result.winnerEntryId,
          confirmedByUserId: scope.actorUserId,
          confirmedAt: now,
        },
      });
    }

    await appendAudit(
      transaction,
      scope.actorUserId,
      "TOURNAMENT_MATCH_RESULT_APPROVED",
      "TOURNAMENT_MATCH_RESULT",
      result.id,
      {
        tournamentId: match.tournamentId,
        matchId: match.id,
        winnerEntryId: result.winnerEntryId,
        isFinal: match.nextMatchId === null,
      },
    );
    return { resultId: result.id, matchId: match.id, status: "APPROVED", isFinal: match.nextMatchId === null };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function rejectTournamentMatchResult(input: DecideTournamentMatchResultInput) {
  const scope = normalizeScope(input.resultId, input.actorUserId);
  const rejectionReason = cleanRequiredReason(input.reason, "TOURNAMENT_RESULT_REJECTION_REASON_REQUIRED");
  await assertResultsPermission(scope.actorUserId);
  const resultScope = await findResultScope(scope.id);

  return prisma.$transaction(async (transaction) => {
    await lockTournament(transaction, resultScope.tournamentId);
    await lockMatches(transaction, [resultScope.id]);
    await lockResult(transaction, scope.id);

    const result = await transaction.tournamentMatchResult.findUnique({
      where: { id: scope.id },
      select: { id: true, tournamentId: true, matchId: true, status: true, activeApprovalKey: true },
    });
    if (!result || result.tournamentId !== resultScope.tournamentId) {
      throw new Error("TOURNAMENT_MATCH_RESULT_NOT_FOUND");
    }
    if (result.status !== "PROPOSED") throw new Error("TOURNAMENT_MATCH_RESULT_NOT_PROPOSED");

    const changed = await transaction.tournamentMatchResult.updateMany({
      where: { id: result.id, status: "PROPOSED", activeApprovalKey: null },
      data: {
        status: "REJECTED",
        rejectionReason,
        decidedByUserId: scope.actorUserId,
        decidedAt: new Date(),
      },
    });
    if (changed.count !== 1) throw new Error("TOURNAMENT_MATCH_RESULT_DECISION_CONFLICT");

    await appendAudit(
      transaction,
      scope.actorUserId,
      "TOURNAMENT_MATCH_RESULT_REJECTED",
      "TOURNAMENT_MATCH_RESULT",
      result.id,
      { tournamentId: result.tournamentId, matchId: result.matchId, rejectionReason },
    );
    return { resultId: result.id, status: "REJECTED" };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function correctTournamentMatchResult(input: CorrectTournamentMatchResultInput) {
  const scope = normalizeScope(input.resultId, input.actorUserId);
  const correctionReason = cleanRequiredReason(
    input.correctionReason,
    "TOURNAMENT_RESULT_CORRECTION_REASON_REQUIRED",
  );
  const payload = normalizePayload(input);
  await assertResultsPermission(scope.actorUserId);
  const resultScope = await findResultScope(scope.id);

  return prisma.$transaction(async (transaction) => {
    await lockTournament(transaction, resultScope.tournamentId);
    await lockMatches(transaction, [resultScope.id]);
    await lockResult(transaction, scope.id);

    const previous = await transaction.tournamentMatchResult.findUnique({
      where: { id: scope.id },
      select: {
        id: true,
        tournamentId: true,
        matchId: true,
        status: true,
        winnerEntryId: true,
        activeApprovalKey: true,
      },
    });
    if (!previous || previous.tournamentId !== resultScope.tournamentId) {
      throw new Error("TOURNAMENT_MATCH_RESULT_NOT_FOUND");
    }
    if (previous.status !== "APPROVED" || previous.activeApprovalKey !== "ACTIVE") {
      throw new Error("TOURNAMENT_MATCH_RESULT_NOT_CORRECTABLE");
    }

    const match = await transaction.tournamentMatch.findUnique({
      where: { id: previous.matchId },
      select: {
        id: true,
        tournamentId: true,
        bracketId: true,
        entryAId: true,
        entryBId: true,
        status: true,
        winnerEntryId: true,
        nextMatchId: true,
        nextSlot: true,
      },
    });
    if (!match || match.tournamentId !== previous.tournamentId) {
      throw new Error("TOURNAMENT_MATCH_NOT_FOUND");
    }
    if (match.status !== "COMPLETED" || match.winnerEntryId !== previous.winnerEntryId) {
      throw new Error("TOURNAMENT_MATCH_RESULT_MATCH_STATE_INVALID");
    }
    assertWinnerIsMatchEntry(payload.winnerEntryId, match.entryAId, match.entryBId);
    assertWinningScore(
      payload.resolutionType,
      payload.winnerEntryId,
      match.entryAId,
      match.entryBId,
      payload.entryAPoints,
      payload.entryBPoints,
    );

    await lockMatches(transaction, [match.nextMatchId]);
    if (match.nextMatchId !== null) {
      const nextMatch = await transaction.tournamentMatch.findUnique({
        where: { id: match.nextMatchId },
        select: { id: true, startedAt: true, completedAt: true, status: true },
      });
      if (!nextMatch) throw new Error("TOURNAMENT_BRACKET_NEXT_MATCH_INVALID");
      if (
        nextMatch.startedAt !== null ||
        nextMatch.completedAt !== null ||
        nextMatch.status === "IN_PROGRESS" ||
        nextMatch.status === "COMPLETED"
      ) {
        throw new Error("TOURNAMENT_RESULT_CORRECTION_LOCKED_NEXT_MATCH_STARTED");
      }
    }

    const sourceReservation = await transaction.championReservation.findFirst({
      where: { sourceTournamentId: match.tournamentId },
      select: { id: true },
    });
    if (sourceReservation) throw new Error("TOURNAMENT_RESULT_CORRECTION_LOCKED_CHAMPION_RESERVATION");

    const tournamentPayout = await transaction.rewardLedger.findFirst({
      where: {
        tournamentId: match.tournamentId,
        rewardPayoutItemId: { not: null },
      },
      select: { id: true },
    });
    if (tournamentPayout) throw new Error("TOURNAMENT_RESULT_CORRECTION_LOCKED_REWARD_PAYOUT");

    if (match.nextMatchId !== null) {
      const nextMatch = await transaction.tournamentMatch.findUnique({
        where: { id: match.nextMatchId },
        select: { entryAId: true, entryBId: true },
      });
      const currentSlot = match.nextSlot === 1
        ? nextMatch?.entryAId
        : match.nextSlot === 2
          ? nextMatch?.entryBId
          : undefined;
      if (currentSlot !== previous.winnerEntryId) {
        throw new Error("TOURNAMENT_BRACKET_NEXT_SLOT_CONFLICT");
      }
    } else {
      if (match.nextSlot !== null) throw new Error("TOURNAMENT_BRACKET_NEXT_SLOT_INVALID");
      const champion = await transaction.tournamentChampion.findUnique({
        where: { tournamentId: match.tournamentId },
        select: { id: true, resultId: true },
      });
      if (!champion || champion.resultId !== previous.id) {
        throw new Error("TOURNAMENT_CHAMPION_RECORD_INVALID");
      }
    }

    const now = new Date();
    const markedCorrected = await transaction.tournamentMatchResult.updateMany({
      where: { id: previous.id, status: "APPROVED", activeApprovalKey: "ACTIVE" },
      data: { status: "CORRECTED", activeApprovalKey: null, correctionReason },
    });
    if (markedCorrected.count !== 1) throw new Error("TOURNAMENT_MATCH_RESULT_CORRECTION_CONFLICT");

    const corrected = await transaction.tournamentMatchResult.create({
      data: {
        id: randomUUID(),
        tournamentId: match.tournamentId,
        matchId: match.id,
        status: "APPROVED",
        resolutionType: payload.resolutionType,
        resolutionReason: payload.resolutionReason,
        winnerEntryId: payload.winnerEntryId,
        entryAPoints: payload.entryAPoints,
        entryBPoints: payload.entryBPoints,
        evidenceReference: payload.evidenceReference,
        submittedByUserId: scope.actorUserId,
        submittedAt: now,
        decidedByUserId: scope.actorUserId,
        decidedAt: now,
        supersedesResultId: previous.id,
        activeApprovalKey: "ACTIVE",
      },
      select: { id: true, status: true },
    });

    const changedMatch = await transaction.tournamentMatch.updateMany({
      where: { id: match.id, status: "COMPLETED", winnerEntryId: previous.winnerEntryId },
      data: { winnerEntryId: payload.winnerEntryId },
    });
    if (changedMatch.count !== 1) throw new Error("TOURNAMENT_MATCH_RESULT_CORRECTION_CONFLICT");

    if (match.nextMatchId !== null) {
      const nextChanged = await transaction.tournamentMatch.updateMany({
        where: {
          id: match.nextMatchId,
          tournamentId: match.tournamentId,
          bracketId: match.bracketId,
          ...(match.nextSlot === 1
            ? { entryAId: previous.winnerEntryId }
            : { entryBId: previous.winnerEntryId }),
          startedAt: null,
          completedAt: null,
          status: { notIn: ["IN_PROGRESS", "COMPLETED"] },
        },
        data: match.nextSlot === 1
          ? { entryAId: payload.winnerEntryId }
          : { entryBId: payload.winnerEntryId },
      });
      if (nextChanged.count !== 1) throw new Error("TOURNAMENT_BRACKET_NEXT_SLOT_CONFLICT");
    } else {
      await transaction.tournamentChampion.update({
        where: { tournamentId: match.tournamentId },
        data: {
          resultId: corrected.id,
          winnerEntryId: payload.winnerEntryId,
          confirmedByUserId: scope.actorUserId,
          confirmedAt: now,
        },
      });
    }

    await appendAudit(
      transaction,
      scope.actorUserId,
      "TOURNAMENT_MATCH_RESULT_CORRECTED",
      "TOURNAMENT_MATCH_RESULT",
      corrected.id,
      {
        tournamentId: match.tournamentId,
        matchId: match.id,
        supersedesResultId: previous.id,
        previousWinnerEntryId: previous.winnerEntryId,
        winnerEntryId: payload.winnerEntryId,
        correctionReason,
        isFinal: match.nextMatchId === null,
      },
    );
    return {
      resultId: corrected.id,
      supersedesResultId: previous.id,
      matchId: match.id,
      status: corrected.status,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
