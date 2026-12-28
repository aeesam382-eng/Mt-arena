export type ReservationSeat = {
  status: "RESERVED" | "CONFIRMED" | "RELEASED" | "EXPIRED" | "CANCELLED";
  expiresAt: Date;
};

export function countOccupiedTournamentSeats(input: {
  registeredEntries: number;
  reservations: ReservationSeat[];
  now?: Date;
}): number {
  const now = input.now ?? new Date();
  const activeReservations = input.reservations.filter((reservation) =>
    (reservation.status === "RESERVED" || reservation.status === "CONFIRMED") && reservation.expiresAt > now
  ).length;
  return input.registeredEntries + activeReservations;
}

export function canAllocateTournamentSeat(input: {
  capacity: number;
  registeredEntries: number;
  reservations: ReservationSeat[];
  now?: Date;
}): boolean {
  if (!Number.isInteger(input.capacity) || input.capacity < 1) return false;
  return countOccupiedTournamentSeats(input) < input.capacity;
}

export function createChampionReservationIdempotencyKey(sourceTournamentId: string, targetTournamentId: string, slot: number): string {
  if (!sourceTournamentId || !targetTournamentId || !Number.isInteger(slot) || slot < 1 || slot > 3) {
    throw new Error("INVALID_CHAMPION_RESERVATION");
  }
  return ["champion-reservation", sourceTournamentId, targetTournamentId, String(slot)].join(":");
}

export function validateChampionBeneficiary(input: {
  format: "SOLO" | "TEAM";
  winningUserId: string | null;
  winningEntryId: string | null;
  rosterUserIds: string[];
  winningEntryRosterUserIds?: string[];
}): void {
  if (input.format === "SOLO") {
    if (!input.winningUserId || input.winningEntryId || input.rosterUserIds.length !== 1 || input.rosterUserIds[0] !== input.winningUserId) {
      throw new Error("INVALID_SOLO_CHAMPION_RESERVATION");
    }
    return;
  }
  const expected = [...(input.winningEntryRosterUserIds ?? [])].sort();
  const actual = [...input.rosterUserIds].sort();
  if (!input.winningEntryId || input.winningUserId || expected.length < 2 || expected.join("|") !== actual.join("|")) {
    throw new Error("TEAM_RESERVATION_MUST_BIND_WINNING_ROSTER");
  }
}
