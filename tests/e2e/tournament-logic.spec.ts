import { test, expect } from "@playwright/test";
import {
  canRegisterForTournament,
  getTournamentRegistrationState,
  isTournamentRosterComplete,
  type TournamentRegistrationInput,
} from "../../src/lib/tournaments";

const now = new Date("2026-12-28T12:00:00.000Z");

function tournament(
  overrides: Partial<TournamentRegistrationInput> = {},
): TournamentRegistrationInput {
  return {
    status: "REGISTRATION_OPEN",
    publishedAt: new Date("2026-12-27T12:00:00.000Z"),
    registrationOpensAt: new Date("2026-12-28T11:00:00.000Z"),
    registrationClosesAt: new Date("2026-12-29T12:00:00.000Z"),
    startsAt: new Date("2026-12-30T12:00:00.000Z"),
    capacity: 32,
    registeredEntries: 4,
    ...overrides,
  };
}

test.describe("tournament registration rules @unit", () => {
  test("returns NOT_PUBLISHED for drafts and unpublished tournaments", () => {
    expect(
      getTournamentRegistrationState(tournament({ status: "DRAFT" }), now),
    ).toBe("NOT_PUBLISHED");
    expect(
      getTournamentRegistrationState(tournament({ publishedAt: null }), now),
    ).toBe("NOT_PUBLISHED");
  });

  test("returns UPCOMING before registration opens or while published but not open", () => {
    expect(
      getTournamentRegistrationState(
        tournament({
          registrationOpensAt: new Date("2026-12-28T12:01:00.000Z"),
        }),
        now,
      ),
    ).toBe("UPCOMING");
    expect(
      getTournamentRegistrationState(
        tournament({ status: "PUBLISHED" }),
        now,
      ),
    ).toBe("UPCOMING");
  });

  test("returns CLOSED after registration closes or the tournament starts", () => {
    expect(
      getTournamentRegistrationState(
        tournament({
          registrationClosesAt: new Date("2026-12-28T11:59:59.000Z"),
        }),
        now,
      ),
    ).toBe("CLOSED");
    expect(
      getTournamentRegistrationState(
        tournament({ startsAt: new Date("2026-12-28T12:00:00.000Z") }),
        now,
      ),
    ).toBe("CLOSED");
    expect(
      getTournamentRegistrationState(
        tournament({ status: "REGISTRATION_CLOSED" }),
        now,
      ),
    ).toBe("CLOSED");
  });

  test("returns FULL when entry capacity has been reached", () => {
    expect(
      getTournamentRegistrationState(
        tournament({ registeredEntries: 32 }),
        now,
      ),
    ).toBe("FULL");
  });

  test("returns OPEN while the registration window and capacity are available", () => {
    expect(getTournamentRegistrationState(tournament(), now)).toBe("OPEN");
  });

  test("blocks duplicate active entries but allows a withdrawn player to return", () => {
    const current = tournament();
    expect(
      canRegisterForTournament({
        tournament: current,
        existingEntryStatus: "REGISTERED",
        now,
      }),
    ).toBe(false);
    expect(
      canRegisterForTournament({
        tournament: current,
        existingEntryStatus: "PENDING_ROSTER",
        now,
      }),
    ).toBe(false);
    expect(
      canRegisterForTournament({
        tournament: current,
        existingEntryStatus: "WITHDRAWN",
        now,
      }),
    ).toBe(true);
    expect(
      canRegisterForTournament({ tournament: current, now }),
    ).toBe(true);
  });

  test("requires OPEN state before allowing any registration", () => {
    expect(
      canRegisterForTournament({
        tournament: tournament({ status: "PUBLISHED" }),
        now,
      }),
    ).toBe(false);
    expect(
      canRegisterForTournament({
        tournament: tournament({ registeredEntries: 32 }),
        now,
      }),
    ).toBe(false);
  });
});

test.describe("tournament roster completion @unit", () => {
  test("SOLO entry completes with exactly one accepted player and no invitations", () => {
    expect(
      isTournamentRosterComplete({
        format: "SOLO",
        teamSize: null,
        acceptedMembers: 1,
        pendingInvitations: 0,
      }),
    ).toBe(true);
    expect(
      isTournamentRosterComplete({
        format: "SOLO",
        teamSize: null,
        acceptedMembers: 1,
        pendingInvitations: 1,
      }),
    ).toBe(false);
  });

  test("TEAM entry requires the owner-defined team size and no pending invitations", () => {
    expect(
      isTournamentRosterComplete({
        format: "TEAM",
        teamSize: 4,
        acceptedMembers: 4,
        pendingInvitations: 0,
      }),
    ).toBe(true);
    expect(
      isTournamentRosterComplete({
        format: "TEAM",
        teamSize: 4,
        acceptedMembers: 3,
        pendingInvitations: 0,
      }),
    ).toBe(false);
    expect(
      isTournamentRosterComplete({
        format: "TEAM",
        teamSize: 4,
        acceptedMembers: 4,
        pendingInvitations: 1,
      }),
    ).toBe(false);
  });

  test("rejects invalid team sizes and negative roster counts", () => {
    expect(
      isTournamentRosterComplete({
        format: "TEAM",
        teamSize: null,
        acceptedMembers: 4,
        pendingInvitations: 0,
      }),
    ).toBe(false);
    expect(
      isTournamentRosterComplete({
        format: "TEAM",
        teamSize: 4,
        acceptedMembers: -1,
        pendingInvitations: 0,
      }),
    ).toBe(false);
  });
});
