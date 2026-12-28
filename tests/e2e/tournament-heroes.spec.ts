import { expect, test } from "@playwright/test";
import { assertTournamentPolicyMutable, createFrozenRewardSnapshot } from "@/lib/heroes/policy";
import { calculateMvpScores, validatePerformanceRecord } from "@/lib/heroes/mvp";
import { canAllocateTournamentSeat, countOccupiedTournamentSeats, validateChampionBeneficiary } from "@/lib/heroes/reservations";
import { createCorrectionEntry, validateRewardLedgerInput } from "@/lib/rewards/ledger";
import { calculateTaskPoints } from "@/lib/tasks/policy";
import { shouldCancelUnpublishedImageContent } from "@/lib/heroes/consent";

test("reward policy is frozen once a tournament starts and snapshot copies announced rules", () => {
  const snapshot = createFrozenRewardSnapshot({
    version: "policy-v1",
    rewards: { champion: { asset: "CASH", amount: 20 } },
    mvpFormula: { version: "mvp-v1", weights: { eliminations: 2, assists: 1 } },
    heroRules: { reservations: 3 },
  });
  expect(snapshot.announcedRewards).toEqual({ champion: { asset: "CASH", amount: 20 } });
  expect(() => assertTournamentPolicyMutable({ status: "IN_PROGRESS", startsAt: new Date(Date.now() - 1000) })).toThrow("TOURNAMENT_POLICY_FROZEN");
  expect(() => assertTournamentPolicyMutable({ status: "PUBLISHED", startsAt: new Date(Date.now() - 1000) })).toThrow("TOURNAMENT_POLICY_FROZEN");
  expect(() => createFrozenRewardSnapshot({
    version: "policy-v2",
    rewards: {},
    mvpFormula: { version: "mvp-v2", weights: { eliminations: 0 } },
    heroRules: {},
  })).toThrow("INVALID_MVP_WEIGHTS");
});

test("MVP score accepts system events and manual entries only with a recorded actor", () => {
  expect(() => validatePerformanceRecord({ userId: "player-a", metricKey: "kills", metricValue: 3, source: "RECORDED_MANUAL", recordedByUserId: null })).toThrow("MANUAL_PERFORMANCE_REQUIRES_ACTOR");
  const result = calculateMvpScores([
    { userId: "player-b", metricKey: "kills", metricValue: 3, source: "SYSTEM", recordedByUserId: null },
    { userId: "player-a", metricKey: "kills", metricValue: 4, source: "RECORDED_MANUAL", recordedByUserId: "staff-a" },
  ], { version: "v1", weights: { kills: 2 } });
  expect(result[0]).toEqual({ userId: "player-a", score: 8 });
});

test("champion reservations consume capacity, including the last available seat", () => {
  const reservations = [{ status: "RESERVED" as const, expiresAt: new Date(Date.now() + 60_000) }];
  expect(countOccupiedTournamentSeats({ registeredEntries: 1, reservations })).toBe(2);
  expect(canAllocateTournamentSeat({ capacity: 2, registeredEntries: 1, reservations })).toBe(false);
  expect(canAllocateTournamentSeat({ capacity: 3, registeredEntries: 1, reservations })).toBe(true);
});

test("team champion reservation is bound to the exact winning roster", () => {
  expect(() => validateChampionBeneficiary({
    format: "TEAM", winningUserId: null, winningEntryId: "entry-1",
    rosterUserIds: ["u1", "u3"], winningEntryRosterUserIds: ["u1", "u2"],
  })).toThrow("TEAM_RESERVATION_MUST_BIND_WINNING_ROSTER");
  expect(() => validateChampionBeneficiary({
    format: "TEAM", winningUserId: null, winningEntryId: "entry-1",
    rosterUserIds: ["u1", "u2"], winningEntryRosterUserIds: ["u2", "u1"],
  })).not.toThrow();
});

test("reward idempotency key is mandatory and corrections are reverse ledger entries", () => {
  const original = {
    idempotencyKey: "award:1", userId: "player-a", communityId: "community-a",
    assetType: "POINTS" as const, amount: 50, reason: "task reward", createdByUserId: "system",
  };
  expect(() => validateRewardLedgerInput({ ...original, idempotencyKey: "" })).toThrow("INVALID_REWARD_LEDGER_ENTRY");
  const correction = createCorrectionEntry(original, { idempotencyKey: "correction:1", createdByUserId: "owner", reason: "reversal" });
  expect(correction.amount).toBe(-50);
  expect(correction.correctionOfId).toBe("award:1");
});

test("daily task caps and repeat decay are enforced", () => {
  expect(calculateTaskPoints({ points: 10, maxCompletionsPerDay: 3, repeatDecayFactor: 0.5, dailyPointsCap: 20, completionNumberToday: 2, pointsAlreadyAwardedToday: 10 })).toBe(5);
  expect(calculateTaskPoints({ points: 10, maxCompletionsPerDay: 1, repeatDecayFactor: 1, dailyPointsCap: 20, completionNumberToday: 2, pointsAlreadyAwardedToday: 0 })).toBe(0);
});

test("withdrawn image consent cancels scheduled content but never rewrites published content", () => {
  expect(shouldCancelUnpublishedImageContent({
    imageOwnerUserId: "player-a", consentUserId: "player-a", consentAllowsImage: false, contentStatus: "SCHEDULED",
  })).toBe(true);
  expect(shouldCancelUnpublishedImageContent({
    imageOwnerUserId: "player-a", consentUserId: "player-a", consentAllowsImage: false, contentStatus: "PUBLISHED",
  })).toBe(false);
});
