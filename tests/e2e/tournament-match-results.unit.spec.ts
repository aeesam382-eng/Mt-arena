import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, test } from "@playwright/test";
import ts from "typescript";

type MatchResultsModule = {
  startTournamentMatch: (input: { matchId: string; actorUserId: string }) => Promise<unknown>;
  submitTournamentMatchResult: (input: {
    matchId: string;
    actorUserId: string;
    winnerEntryId: string;
    resolutionType: "NORMAL" | "WALKOVER" | "DISQUALIFICATION";
    resolutionReason?: string | null;
    entryAPoints?: number | null;
    entryBPoints?: number | null;
  }) => Promise<unknown>;
  rejectTournamentMatchResult: (input: {
    resultId: string;
    actorUserId: string;
    reason?: string;
  }) => Promise<unknown>;
  correctTournamentMatchResult: (input: {
    resultId: string;
    actorUserId: string;
    winnerEntryId: string;
    resolutionType: "NORMAL" | "WALKOVER" | "DISQUALIFICATION";
    correctionReason: string;
  }) => Promise<unknown>;
};

type MockMatch = {
  id: string;
  tournamentId: string;
  status: string;
  entryAId: string | null;
  entryBId: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  winnerEntryId: string | null;
};

type HarnessOptions = {
  ownerUserId?: string | null;
  hasPermission?: boolean;
  match?: Partial<MockMatch>;
};

function createHarness(options: HarnessOptions = {}) {
  const calls = {
    transactions: 0,
    resultCreates: 0,
    resultUpdates: 0,
    matchUpdates: 0,
    auditCreates: 0,
  };

  const match: MockMatch = {
    id: "match-1",
    tournamentId: "tournament-1",
    status: "IN_PROGRESS",
    entryAId: "entry-a",
    entryBId: "entry-b",
    startedAt: new Date("2026-12-30T12:00:00.000Z"),
    completedAt: null,
    winnerEntryId: null,
    ...options.match,
  };

  const transaction = {
    $queryRawUnsafe: async () => [{ id: "locked-row" }],
    tournamentMatch: {
      findUnique: async () => ({ ...match }),
      updateMany: async () => {
        calls.matchUpdates += 1;
        return { count: 1 };
      },
    },
    tournamentMatchResult: {
      findFirst: async () => null,
      findUnique: async () => ({
        id: "result-1",
        tournamentId: "tournament-1",
        matchId: "match-1",
        status: "PROPOSED",
        winnerEntryId: "entry-a",
        activeApprovalKey: null,
      }),
      create: async () => {
        calls.resultCreates += 1;
        return { id: "result-created", status: "PROPOSED", submittedAt: new Date() };
      },
      updateMany: async () => {
        calls.resultUpdates += 1;
        return { count: 1 };
      },
    },
    auditLog: {
      create: async () => {
        calls.auditCreates += 1;
        return {};
      },
    },
  };

  const prisma = {
    platformOwner: {
      findUnique: async () => options.ownerUserId === undefined
        ? { userId: "platform-owner" }
        : options.ownerUserId === null
          ? null
          : { userId: options.ownerUserId },
    },
    tournamentMatch: {
      findUnique: async () => ({ id: "match-1", tournamentId: "tournament-1" }),
    },
    tournamentMatchResult: {
      findUnique: async () => ({ matchId: "match-1", tournamentId: "tournament-1" }),
    },
    $transaction: async (callback: (tx: typeof transaction) => Promise<unknown>) => {
      calls.transactions += 1;
      return callback(transaction);
    },
  };

  const source = readFileSync(
    resolve(process.cwd(), "src/lib/tournaments/match-results-service.ts"),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });

  const exportsObject: Record<string, unknown> = {};
  const moduleObject = { exports: exportsObject };
  const mockRequire = (specifier: string) => {
    if (specifier === "node:crypto") return { randomUUID: () => "generated-result-id" };
    if (specifier === "@prisma/client") {
      return { Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } };
    }
    if (specifier === "@/lib/admin-authorization") {
      return {
        hasAdminPermission: async (_actorUserId: string, permission: string) =>
          options.hasPermission === true && permission === "tournaments.results.manage",
      };
    }
    if (specifier === "@/lib/prisma") return { prisma };
    throw new Error("Unexpected service dependency: " + specifier);
  };

  runInNewContext(compiled.outputText, {
    exports: exportsObject,
    module: moduleObject,
    require: mockRequire,
  });

  return {
    service: moduleObject.exports as MatchResultsModule,
    calls,
  };
}

const validSubmit = {
  matchId: "match-1",
  actorUserId: "admin-user",
  winnerEntryId: "entry-a",
  resolutionType: "NORMAL" as const,
  entryAPoints: 5,
  entryBPoints: 3,
};

function expectNoResultWrites(calls: ReturnType<typeof createHarness>["calls"]) {
  expect(calls.resultCreates).toBe(0);
  expect(calls.resultUpdates).toBe(0);
}

test.describe("Tournament match result service validation and authorization", () => {
  test("denies an actor who is neither the platform owner nor permitted, without result writes", async () => {
    const harness = createHarness({ ownerUserId: "different-owner", hasPermission: false });

    await expect(
      harness.service.submitTournamentMatchResult(validSubmit),
    ).rejects.toThrow("TOURNAMENT_RESULTS_PERMISSION_DENIED");

    expect(harness.calls.transactions).toBe(0);
    expectNoResultWrites(harness.calls);
  });

  test("allows the platform owner through a non-result-writing match path", async () => {
    const harness = createHarness({
      ownerUserId: "platform-owner",
      match: {
        status: "SCHEDULED",
        startedAt: null,
      },
    });

    await expect(
      harness.service.startTournamentMatch({ matchId: "match-1", actorUserId: "platform-owner" }),
    ).resolves.toMatchObject({ status: "IN_PROGRESS" });

    expect(harness.calls.matchUpdates).toBe(1);
    expectNoResultWrites(harness.calls);
  });

  test("allows the results permission through a non-result-writing match path", async () => {
    const harness = createHarness({
      ownerUserId: "different-owner",
      hasPermission: true,
      match: {
        status: "SCHEDULED",
        startedAt: null,
      },
    });

    await expect(
      harness.service.startTournamentMatch({ matchId: "match-1", actorUserId: "admin-user" }),
    ).resolves.toMatchObject({ status: "IN_PROGRESS" });

    expect(harness.calls.matchUpdates).toBe(1);
    expectNoResultWrites(harness.calls);
  });

  test("rejects a winner who is not one of the match participants without result writes", async () => {
    const harness = createHarness({ ownerUserId: "different-owner", hasPermission: true });

    await expect(
      harness.service.submitTournamentMatchResult({
        ...validSubmit,
        winnerEntryId: "entry-outsider",
      }),
    ).rejects.toThrow("TOURNAMENT_RESULT_WINNER_NOT_IN_MATCH");

    expectNoResultWrites(harness.calls);
  });

  test("rejects negative NORMAL points without result writes", async () => {
    const harness = createHarness();

    await expect(
      harness.service.submitTournamentMatchResult({
        ...validSubmit,
        entryAPoints: -1,
        entryBPoints: 0,
      }),
    ).rejects.toThrow("INVALID_TOURNAMENT_RESULT_POINTS");

    expectNoResultWrites(harness.calls);
  });

  test("rejects unpaired NORMAL points without result writes", async () => {
    const harness = createHarness();

    await expect(
      harness.service.submitTournamentMatchResult({
        ...validSubmit,
        entryBPoints: null,
      }),
    ).rejects.toThrow("TOURNAMENT_RESULT_POINTS_MUST_BE_PAIRED");

    expectNoResultWrites(harness.calls);
  });

  test("rejects a NORMAL result when the winner does not have the higher score", async () => {
    const harness = createHarness({ ownerUserId: "different-owner", hasPermission: true });

    await expect(
      harness.service.submitTournamentMatchResult({
        ...validSubmit,
        entryAPoints: 2,
        entryBPoints: 5,
      }),
    ).rejects.toThrow("TOURNAMENT_RESULT_WINNER_MUST_HAVE_HIGHER_SCORE");

    expectNoResultWrites(harness.calls);
  });

  test("rejects WALKOVER without a resolution reason and without result writes", async () => {
    const harness = createHarness();

    await expect(
      harness.service.submitTournamentMatchResult({
        ...validSubmit,
        resolutionType: "WALKOVER",
        entryAPoints: null,
        entryBPoints: null,
      }),
    ).rejects.toThrow("TOURNAMENT_RESULT_RESOLUTION_REASON_REQUIRED");

    expectNoResultWrites(harness.calls);
  });

  test("rejects DISQUALIFICATION without a resolution reason and without result writes", async () => {
    const harness = createHarness();

    await expect(
      harness.service.submitTournamentMatchResult({
        ...validSubmit,
        resolutionType: "DISQUALIFICATION",
        entryAPoints: null,
        entryBPoints: null,
      }),
    ).rejects.toThrow("TOURNAMENT_RESULT_RESOLUTION_REASON_REQUIRED");

    expectNoResultWrites(harness.calls);
  });

  test("rejects result rejection without a reason and without result writes", async () => {
    const harness = createHarness();

    await expect(
      harness.service.rejectTournamentMatchResult({
        resultId: "result-1",
        actorUserId: "admin-user",
      }),
    ).rejects.toThrow("TOURNAMENT_RESULT_REJECTION_REASON_REQUIRED");

    expectNoResultWrites(harness.calls);
  });

  test("rejects result correction without a reason and without result writes", async () => {
    const harness = createHarness();

    await expect(
      harness.service.correctTournamentMatchResult({
        resultId: "result-1",
        actorUserId: "admin-user",
        winnerEntryId: "entry-a",
        resolutionType: "NORMAL",
        correctionReason: "   ",
      }),
    ).rejects.toThrow("TOURNAMENT_RESULT_CORRECTION_REASON_REQUIRED");

    expectNoResultWrites(harness.calls);
  });
});
