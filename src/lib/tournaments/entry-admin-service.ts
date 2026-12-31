import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type TournamentEntryAdminAction = "DISQUALIFY" | "REINSTATE";

type ChangeTournamentEntryStatusInput = {
  entryId: string;
  actorUserId: string;
  action: TournamentEntryAdminAction;
  reason?: string;
};

const RESTORABLE_STATUSES = new Set(["REGISTERED", "PENDING_ROSTER"]);

function cleanReason(value: string | undefined, required: boolean): string | null {
  const reason = value?.trim() ?? "";
  if (required && !reason) throw new Error("DISQUALIFICATION_REASON_REQUIRED");
  if (reason.length > 500) throw new Error("REASON_TOO_LONG");
  return reason || null;
}

export async function changeTournamentEntryStatus(input: ChangeTournamentEntryStatusInput) {
  const entryId = input.entryId.trim();
  const actorUserId = input.actorUserId.trim();
  if (!entryId || !actorUserId) throw new Error("INVALID_TOURNAMENT_ENTRY_SCOPE");
  if (input.action !== "DISQUALIFY" && input.action !== "REINSTATE") {
    throw new Error("INVALID_TOURNAMENT_ENTRY_ACTION");
  }
  const reason = cleanReason(input.reason, input.action === "DISQUALIFY");

  return prisma.$transaction(async (tx) => {
    // Read only the tournament scope first; all mutable entry reads happen after its lock.
    const scope = await tx.tournamentEntry.findUnique({
      where: { id: entryId },
      select: { tournamentId: true },
    });
    if (!scope) throw new Error("TOURNAMENT_ENTRY_NOT_FOUND");

    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Tournament" WHERE "id" = ${scope.tournamentId} FOR UPDATE
    `;
    if (locked.length !== 1) throw new Error("TOURNAMENT_NOT_FOUND");

    const tournament = await tx.tournament.findUnique({
      where: { id: scope.tournamentId },
      select: { id: true, status: true, capacity: true, startsAt: true, endsAt: true },
    });
    if (!tournament) throw new Error("TOURNAMENT_NOT_FOUND");

    const entry = await tx.tournamentEntry.findUnique({
      where: { id: entryId },
      select: { id: true, tournamentId: true, status: true },
    });
    if (!entry || entry.tournamentId !== tournament.id) {
      throw new Error("TOURNAMENT_ENTRY_NOT_FOUND");
    }

    let previousStatus: string;
    let nextStatus: "DISQUALIFIED" | "REGISTERED" | "PENDING_ROSTER";

    if (input.action === "DISQUALIFY") {
      if (entry.status !== "REGISTERED" && entry.status !== "PENDING_ROSTER") {
        throw new Error("TOURNAMENT_ENTRY_NOT_DISQUALIFIABLE");
      }
      previousStatus = entry.status;
      nextStatus = "DISQUALIFIED";
    } else {
      if (entry.status !== "DISQUALIFIED") {
        throw new Error("TOURNAMENT_ENTRY_NOT_DISQUALIFIED");
      }
      const now = new Date();
      if (
        tournament.status === "IN_PROGRESS" ||
        tournament.status === "CANCELLED" ||
        tournament.status === "COMPLETED" ||
        tournament.startsAt <= now ||
        (tournament.endsAt !== null && tournament.endsAt <= now)
      ) {
        throw new Error("TOURNAMENT_REINSTATEMENT_CLOSED");
      }

      const latestDisqualification = await tx.auditLog.findFirst({
        where: {
          targetType: "TOURNAMENT_ENTRY",
          targetId: entry.id,
          action: "TOURNAMENT_ENTRY_DISQUALIFIED",
          outcome: "SUCCESS",
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { metadata: true },
      });
      const metadata = latestDisqualification?.metadata;
      const recordedStatus =
        metadata && typeof metadata === "object" && !Array.isArray(metadata)
          ? (metadata as Record<string, unknown>).previousStatus
          : null;
      if (typeof recordedStatus !== "string" || !RESTORABLE_STATUSES.has(recordedStatus)) {
        throw new Error("TOURNAMENT_ENTRY_REINSTATEMENT_HISTORY_INVALID");
      }
      previousStatus = "DISQUALIFIED";
      nextStatus = recordedStatus as "REGISTERED" | "PENDING_ROSTER";

      const [activeEntries, activeReservations] = await Promise.all([
        tx.tournamentEntry.count({
          where: {
            tournamentId: tournament.id,
            status: { in: ["REGISTERED", "PENDING_ROSTER"] },
          },
        }),
        tx.championReservation.count({
          where: {
            targetTournamentId: tournament.id,
            status: { in: ["RESERVED", "CONFIRMED"] },
            expiresAt: { gt: now },
          },
        }),
      ]);
      if (activeEntries + activeReservations >= tournament.capacity) {
        throw new Error("TOURNAMENT_CAPACITY_FULL");
      }
    }

    const changed = await tx.tournamentEntry.updateMany({
      where: { id: entry.id, tournamentId: tournament.id, status: entry.status },
      data: { status: nextStatus },
    });
    if (changed.count !== 1) throw new Error("TOURNAMENT_ENTRY_STATUS_CONFLICT");

    await tx.auditLog.create({
      data: {
        actorUserId,
        action: input.action === "DISQUALIFY"
          ? "TOURNAMENT_ENTRY_DISQUALIFIED"
          : "TOURNAMENT_ENTRY_REINSTATED",
        targetType: "TOURNAMENT_ENTRY",
        targetId: entry.id,
        outcome: "SUCCESS",
        metadata: { previousStatus, nextStatus, reason },
      },
    });

    return { status: nextStatus };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
