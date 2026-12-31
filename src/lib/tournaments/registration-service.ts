export type TournamentFormat = "SOLO" | "TEAM";
export type TournamentStatus = "DRAFT" | "PUBLISHED" | "REGISTRATION_OPEN" | "REGISTRATION_CLOSED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type TournamentEntryStatus = "PENDING_ROSTER" | "REGISTERED" | "WITHDRAWN" | "DISQUALIFIED";

export type TournamentRegistrationState = "NOT_PUBLISHED" | "UPCOMING" | "CLOSED" | "FULL" | "OPEN";

export interface TournamentRegistrationInput {
  status: TournamentStatus;
  publishedAt: Date | null;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date;
  startsAt: Date;
  capacity: number;
  registeredEntries: number;
}

export interface TournamentRosterCheck {
  format: TournamentFormat;
  teamSize: number | null;
  acceptedMembers: number;
  pendingInvitations: number;
}

const CLOSED_STATUSES = new Set<TournamentStatus>(["REGISTRATION_CLOSED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);

export function getTournamentRegistrationState(tournament: TournamentRegistrationInput, now: Date = new Date()): TournamentRegistrationState {
  if (!tournament.publishedAt || tournament.status === "DRAFT") return "NOT_PUBLISHED";
  if (CLOSED_STATUSES.has(tournament.status) || now >= tournament.registrationClosesAt || now >= tournament.startsAt) return "CLOSED";
  if (tournament.status !== "REGISTRATION_OPEN" && tournament.status !== "PUBLISHED") return "UPCOMING";
  if (tournament.registrationOpensAt && now < tournament.registrationOpensAt) return "UPCOMING";
  if (tournament.registeredEntries >= tournament.capacity) return "FULL";
  return tournament.status === "REGISTRATION_OPEN" ? "OPEN" : "UPCOMING";
}

export function canRegisterForTournament(input: { tournament: TournamentRegistrationInput; existingEntryStatus?: TournamentEntryStatus | null; now?: Date }): boolean {
  const { tournament, existingEntryStatus = null, now = new Date() } = input;
  if (existingEntryStatus !== null && existingEntryStatus !== "WITHDRAWN") return false;
  return getTournamentRegistrationState(tournament, now) === "OPEN";
}

export function isTournamentRosterComplete({ format, teamSize, acceptedMembers, pendingInvitations }: TournamentRosterCheck): boolean {
  if (!Number.isInteger(acceptedMembers) || acceptedMembers < 0 || !Number.isInteger(pendingInvitations) || pendingInvitations < 0 || pendingInvitations !== 0) return false;
  const required = format === "SOLO" ? 1 : teamSize;
  return required !== null && Number.isInteger(required) && required >= 1 && acceptedMembers === required;
}
