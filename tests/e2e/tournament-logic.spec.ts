import { test, expect } from "@playwright/test";
import { canRegisterForTournament, getTournamentRegistrationState, isTournamentRosterComplete, type TournamentRegistrationInput } from "../../src/lib/tournaments/registration-service";

const now = new Date("2026-12-28T12:00:00.000Z");
function tournament(overrides: Partial<TournamentRegistrationInput> = {}): TournamentRegistrationInput {
  return { status:"REGISTRATION_OPEN", publishedAt:new Date("2026-12-27T00:00:00Z"), registrationOpensAt:new Date("2026-12-28T11:00:00Z"), registrationClosesAt:new Date("2026-12-29T00:00:00Z"), startsAt:new Date("2026-12-30T00:00:00Z"), capacity:16, registeredEntries:2, ...overrides };
}

test.describe("Tournament registration state",()=>{
  test("NOT_PUBLISHED when draft or not published",()=>{
    expect(getTournamentRegistrationState(tournament({status:"DRAFT"}),now)).toBe("NOT_PUBLISHED");
    expect(getTournamentRegistrationState(tournament({publishedAt:null}),now)).toBe("NOT_PUBLISHED");
  });
  test("UPCOMING before opening and while published but not accepting entries",()=>{
    expect(getTournamentRegistrationState(tournament({registrationOpensAt:new Date("2026-12-28T12:01:00Z")}),now)).toBe("UPCOMING");
    expect(getTournamentRegistrationState(tournament({status:"PUBLISHED"}),now)).toBe("UPCOMING");
  });
  test("CLOSED after closing or tournament start",()=>{
    expect(getTournamentRegistrationState(tournament({registrationClosesAt:new Date("2026-12-28T11:59:00Z")}),now)).toBe("CLOSED");
    expect(getTournamentRegistrationState(tournament({startsAt:now}),now)).toBe("CLOSED");
    expect(getTournamentRegistrationState(tournament({status:"REGISTRATION_CLOSED"}),now)).toBe("CLOSED");
  });
  test("FULL at capacity",()=>expect(getTournamentRegistrationState(tournament({registeredEntries:16}),now)).toBe("FULL"));
  test("OPEN inside the registration window with capacity",()=>expect(getTournamentRegistrationState(tournament(),now)).toBe("OPEN"));
});
test.describe("Registration eligibility",()=>{
  test("blocks an existing registration and permits a withdrawn player to return",()=>{
    const current=tournament();
    expect(canRegisterForTournament({tournament:current,existingEntryStatus:"REGISTERED",now})).toBe(false);
    expect(canRegisterForTournament({tournament:current,existingEntryStatus:"PENDING_ROSTER",now})).toBe(false);
    expect(canRegisterForTournament({tournament:current,existingEntryStatus:"WITHDRAWN",now})).toBe(true);
    expect(canRegisterForTournament({tournament:current,now})).toBe(true);
  });
  test("blocks registration outside OPEN",()=>{
    expect(canRegisterForTournament({tournament:tournament({status:"PUBLISHED"}),now})).toBe(false);
    expect(canRegisterForTournament({tournament:tournament({registeredEntries:16}),now})).toBe(false);
  });
});
test.describe("Team roster completion",()=>{
  test("SOLO requires one accepted member and no pending invitations",()=>{
    expect(isTournamentRosterComplete({format:"SOLO",teamSize:null,acceptedMembers:1,pendingInvitations:0})).toBe(true);
    expect(isTournamentRosterComplete({format:"SOLO",teamSize:null,acceptedMembers:1,pendingInvitations:1})).toBe(false);
  });
  test("TEAM requires exactly owner-defined size and no pending invitations",()=>{
    expect(isTournamentRosterComplete({format:"TEAM",teamSize:4,acceptedMembers:4,pendingInvitations:0})).toBe(true);
    expect(isTournamentRosterComplete({format:"TEAM",teamSize:4,acceptedMembers:3,pendingInvitations:0})).toBe(false);
    expect(isTournamentRosterComplete({format:"TEAM",teamSize:4,acceptedMembers:4,pendingInvitations:1})).toBe(false);
  });
  test("rejects invalid counts and team sizes",()=>{
    expect(isTournamentRosterComplete({format:"TEAM",teamSize:null,acceptedMembers:4,pendingInvitations:0})).toBe(false);
    expect(isTournamentRosterComplete({format:"TEAM",teamSize:4,acceptedMembers:-1,pendingInvitations:0})).toBe(false);
  });
});
