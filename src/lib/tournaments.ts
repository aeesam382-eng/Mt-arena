export type TournamentFormat = "SOLO" | "TEAM";
export type TournamentStatus =
  | "DRAFT"
  | "PUBLISHED"
  | "REGISTRATION_OPEN"
  | "REGISTRATION_CLOSED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";
export type TournamentEntryStatus =
  | "PENDING_ROSTER"
  | "REGISTERED"
  | "WITHDRAWN"
  | "DISQUALIFIED";

export type TournamentRegistrationState =
  | "NOT_PUBLISHED"
  | "UPCOMING"
  | "CLOSED"
  | "FULL"
  | "OPEN";

export interface TournamentRegistrationInput {
  status: TournamentStatus;
  publishedAt: Date | null;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date;
  startsAt: Date;
  capacity: number;
  registeredEntries: number;
}

export interface TournamentRegistrationCheck {
  tournament: TournamentRegistrationInput;
  existingEntryStatus?: TournamentEntryStatus | null;
  now?: Date;
}

export interface TournamentRosterCheck {
  format: TournamentFormat;
  teamSize: number | null;
  acceptedMembers: number;
  pendingInvitations: number;
}

const CLOSED_STATUSES = new Set<TournamentStatus>([
  "REGISTRATION_CLOSED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

export function getTournamentRegistrationState(
  tournament: TournamentRegistrationInput,
  now: Date = new Date(),
): TournamentRegistrationState {
  if (!tournament.publishedAt || tournament.status === "DRAFT") {
    return "NOT_PUBLISHED";
  }

  if (
    CLOSED_STATUSES.has(tournament.status) ||
    now.getTime() >= tournament.registrationClosesAt.getTime() ||
    now.getTime() >= tournament.startsAt.getTime()
  ) {
    return "CLOSED";
  }

  if (
    tournament.status !== "REGISTRATION_OPEN" ||
    (tournament.registrationOpensAt !== null &&
      now.getTime() < tournament.registrationOpensAt.getTime())
  ) {
    return "UPCOMING";
  }

  if (tournament.registeredEntries >= tournament.capacity) {
    return "FULL";
  }

  return "OPEN";
}

export function canRegisterForTournament({
  tournament,
  existingEntryStatus = null,
  now = new Date(),
}: TournamentRegistrationCheck): boolean {
  if (
    existingEntryStatus !== null &&
    existingEntryStatus !== "WITHDRAWN"
  ) {
    return false;
  }

  return getTournamentRegistrationState(tournament, now) === "OPEN";
}

export function isTournamentRosterComplete({
  format,
  teamSize,
  acceptedMembers,
  pendingInvitations,
}: TournamentRosterCheck): boolean {
  if (
    !Number.isInteger(acceptedMembers) ||
    acceptedMembers < 0 ||
    !Number.isInteger(pendingInvitations) ||
    pendingInvitations < 0 ||
    pendingInvitations !== 0
  ) {
    return false;
  }

  const requiredMembers = format === "SOLO" ? 1 : teamSize;

  if (
    requiredMembers === null ||
    !Number.isInteger(requiredMembers) ||
    requiredMembers < 1
  ) {
    return false;
  }

  return acceptedMembers === requiredMembers;
}
