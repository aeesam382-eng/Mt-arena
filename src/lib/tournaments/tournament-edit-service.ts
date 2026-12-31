import { Prisma } from "@prisma/client";
import { hasAdminPermission } from "@/lib/admin-authorization";
import { prisma } from "@/lib/prisma";

type TournamentFormat = "SOLO" | "TEAM";

export interface UpdateTournamentInput {
  tournamentId: string;
  actorUserId: string;
  communityId: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  rulesEn?: string | null;
  rulesAr?: string | null;
  format: TournamentFormat;
  teamSize?: number | null;
  capacity: number;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date;
  startsAt: Date;
  endsAt?: Date | null;
}

function requiredText(value: string, errorCode: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(errorCode);
  return normalized;
}

function optionalText(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? "";
  return normalized || null;
}

function validDate(value: Date | null, errorCode: string): void {
  if (value !== null && (!(value instanceof Date) || Number.isNaN(value.getTime()))) {
    throw new Error(errorCode);
  }
}

function sameDate(left: Date | null, right: Date | null): boolean {
  return left === null ? right === null : right !== null && left.getTime() === right.getTime();
}

export async function updateTournament(input: UpdateTournamentInput) {
  const tournamentId = input.tournamentId.trim();
  const actorUserId = input.actorUserId.trim();
  const communityId = requiredText(input.communityId, "TOURNAMENT_COMMUNITY_REQUIRED");
  const titleEn = requiredText(input.titleEn, "TOURNAMENT_TITLE_EN_REQUIRED");
  const titleAr = requiredText(input.titleAr, "TOURNAMENT_TITLE_AR_REQUIRED");
  const descriptionEn = requiredText(input.descriptionEn, "TOURNAMENT_DESCRIPTION_EN_REQUIRED");
  const descriptionAr = requiredText(input.descriptionAr, "TOURNAMENT_DESCRIPTION_AR_REQUIRED");

  if (!tournamentId || !actorUserId) throw new Error("INVALID_TOURNAMENT_SCOPE");
  if (input.format !== "SOLO" && input.format !== "TEAM") throw new Error("INVALID_TOURNAMENT_FORMAT");
  if (!Number.isInteger(input.capacity) || input.capacity <= 0) throw new Error("INVALID_TOURNAMENT_CAPACITY");
  if (input.format === "TEAM") {
    if (!Number.isInteger(input.teamSize) || (input.teamSize ?? 0) < 2) {
      throw new Error("INVALID_TOURNAMENT_TEAM_SIZE");
    }
  } else if (input.teamSize !== null && input.teamSize !== undefined) {
    throw new Error("SOLO_TEAM_SIZE_MUST_BE_EMPTY");
  }

  validDate(input.registrationOpensAt, "INVALID_REGISTRATION_OPENS_AT");
  validDate(input.registrationClosesAt, "INVALID_REGISTRATION_CLOSES_AT");
  validDate(input.startsAt, "INVALID_TOURNAMENT_STARTS_AT");
  validDate(input.endsAt ?? null, "INVALID_TOURNAMENT_ENDS_AT");

  if (
    (input.registrationOpensAt && input.registrationOpensAt >= input.registrationClosesAt) ||
    input.registrationClosesAt >= input.startsAt ||
    (input.endsAt && input.startsAt >= input.endsAt)
  ) {
    throw new Error("INVALID_TOURNAMENT_DATE_ORDER");
  }

  if (!await hasAdminPermission(actorUserId, "admin.access")) {
    throw new Error("TOURNAMENT_ADMIN_PERMISSION_REQUIRED");
  }

  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Tournament" WHERE "id" = ${tournamentId} FOR UPDATE
    `;
    if (lockedRows.length !== 1) throw new Error("TOURNAMENT_NOT_FOUND");

    const existing = await tx.tournament.findUnique({
      where: { id: tournamentId },
      select: {
        id: true,
        communityId: true,
        titleEn: true,
        titleAr: true,
        descriptionEn: true,
        descriptionAr: true,
        rulesEn: true,
        rulesAr: true,
        format: true,
        teamSize: true,
        capacity: true,
        status: true,
        registrationOpensAt: true,
        registrationClosesAt: true,
        startsAt: true,
        endsAt: true,
      },
    });
    if (!existing) throw new Error("TOURNAMENT_NOT_FOUND");
    if (existing.status === "COMPLETED") throw new Error("TOURNAMENT_COMPLETED");
    if (existing.status === "CANCELLED") throw new Error("TOURNAMENT_CANCELLED");

    const community = await tx.community.findUnique({
      where: { id: communityId },
      select: { id: true },
    });
    if (!community) throw new Error("TOURNAMENT_COMMUNITY_NOT_FOUND");

    const participants = await tx.tournamentEntry.count({
      where: { tournamentId, status: { in: ["PENDING_ROSTER", "REGISTERED"] } },
    });
    const structureLocked =
      !["DRAFT", "PUBLISHED", "REGISTRATION_OPEN"].includes(existing.status) ||
      (existing.status !== "DRAFT" && participants > 0);
    if (
      structureLocked &&
      (
        communityId !== existing.communityId ||
        input.format !== existing.format ||
        (input.teamSize ?? null) !== existing.teamSize ||
        input.capacity !== existing.capacity
      )
    ) {
      throw new Error("TOURNAMENT_STRUCTURE_LOCKED");
    }

    const registrationOpensAt = input.registrationOpensAt;
    const endsAt = input.endsAt ?? null;
    const datesChanged =
      !sameDate(registrationOpensAt, existing.registrationOpensAt) ||
      !sameDate(input.registrationClosesAt, existing.registrationClosesAt) ||
      !sameDate(input.startsAt, existing.startsAt) ||
      !sameDate(endsAt, existing.endsAt);
    const now = new Date();
    const datesLocked =
      existing.status === "REGISTRATION_CLOSED" ||
      existing.status === "IN_PROGRESS" ||
      (
        existing.status !== "DRAFT" &&
        (
          existing.registrationClosesAt <= now ||
          existing.startsAt <= now
        )
      );
    if (datesLocked && datesChanged) throw new Error("TOURNAMENT_DATES_LOCKED");

    const updated = await tx.tournament.update({
      where: { id: tournamentId },
      data: {
        communityId,
        titleEn,
        titleAr,
        descriptionEn,
        descriptionAr,
        rulesEn: optionalText(input.rulesEn),
        rulesAr: optionalText(input.rulesAr),
        format: input.format,
        teamSize: input.format === "TEAM" ? input.teamSize! : null,
        capacity: input.capacity,
        registrationOpensAt,
        registrationClosesAt: input.registrationClosesAt,
        startsAt: input.startsAt,
        endsAt,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId,
        action: "TOURNAMENT_UPDATED",
        targetType: "TOURNAMENT",
        targetId: tournamentId,
        outcome: "SUCCESS",
        metadata: {
          communityId,
          format: input.format,
          teamSize: input.format === "TEAM" ? input.teamSize : null,
          capacity: input.capacity,
        },
      },
    });

    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
