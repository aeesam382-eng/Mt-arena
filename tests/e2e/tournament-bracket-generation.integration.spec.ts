import { randomUUID } from "node:crypto";
import { PrismaClient, type TournamentEntryStatus, type TournamentStatus } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { generateTournamentBracket } from "../../src/lib/tournaments/bracket-generation-service";

const databaseUrl = process.env.DATABASE_URL;
const hasIsolatedCiDatabase = (() => {
  if (process.env.CI !== "true" || !databaseUrl) return false;
  try {
    const parsed = new URL(databaseUrl);
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname) &&
      parsed.pathname === "/mt_arena_ci";
  } catch {
    return false;
  }
})();

test.skip(!hasIsolatedCiDatabase, "Requires CI=true and the isolated local mt_arena_ci database.");

const prisma = hasIsolatedCiDatabase ? new PrismaClient() : null;

test.afterAll(async () => {
  await prisma?.$disconnect();
});

type Fixture = {
  tournamentId: string;
  creatorId: string;
  gameId: string;
  communityId: string;
  entryIds: string[];
};

type AdminActor = {
  userId: string;
  teamMemberId: string;
  roleId: string;
};

type CiPlatformOwner = {
  userId: string;
};

function db(): PrismaClient {
  if (!prisma) throw new Error("The isolated local mt_arena_ci database is required.");
  return prisma;
}

async function createFixture(
  statuses: TournamentEntryStatus[],
  options: { tournamentStatus?: TournamentStatus; startsAt?: Date } = {},
): Promise<Fixture> {
  const client = db();
  const suffix = "bracket-generation-" + randomUUID();
  const creator = await client.user.create({
    data: {
      email: suffix + "-creator@example.test",
      displayName: "Bracket fixture creator",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });
  const game = await client.game.create({
    data: { slug: suffix, name: "Bracket generation fixture", isEnabled: true },
  });
  const community = await client.community.create({
    data: { gameId: game.id, slug: suffix, name: "Bracket generation fixture", isEnabled: true },
  });
  const now = Date.now();
  const tournament = await client.tournament.create({
    data: {
      communityId: community.id,
      createdById: creator.id,
      titleEn: "Bracket generation integration fixture",
      titleAr: "اختبار تكامل توليد البراكت",
      descriptionEn: "Temporary isolated bracket fixture",
      descriptionAr: "بيانات اختبار براكت مؤقتة ومعزولة",
      format: "SOLO",
      capacity: Math.max(statuses.length, 8),
      status: options.tournamentStatus ?? "REGISTRATION_CLOSED",
      publishedAt: new Date(now - 120_000),
      registrationOpensAt: new Date(now - 3_600_000),
      registrationClosesAt: new Date(now - 60_000),
      startsAt: options.startsAt ?? new Date(now + 3_600_000),
    },
  });

  const entryIds: string[] = [];
  for (let index = 0; index < statuses.length; index += 1) {
    const entry = await client.tournamentEntry.create({
      data: {
        tournamentId: tournament.id,
        status: statuses[index],
        createdAt: new Date(now + index * 1_000),
      },
      select: { id: true },
    });
    entryIds.push(entry.id);
  }

  return {
    tournamentId: tournament.id,
    creatorId: creator.id,
    gameId: game.id,
    communityId: community.id,
    entryIds,
  };
}

async function cleanupFixture(fixture: Fixture): Promise<void> {
  const client = db();
  const brackets = await client.tournamentBracket.findMany({
    where: { tournamentId: fixture.tournamentId },
    select: { id: true },
  });
  const bracketIds = brackets.map((bracket) => bracket.id);

  await client.tournamentMatch.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  if (bracketIds.length > 0) {
    await client.tournamentBracket.updateMany({
      where: { id: { in: bracketIds } },
      data: { supersededByBracketId: null },
    });
    await client.auditLog.deleteMany({
      where: {
        targetType: "TOURNAMENT_BRACKET",
        targetId: { in: bracketIds },
      },
    });
    await client.tournamentBracket.deleteMany({
      where: { id: { in: bracketIds } },
    });
  }
  await client.auditLog.deleteMany({
    where: {
      targetType: "TOURNAMENT_ENTRY",
      targetId: { in: fixture.entryIds },
    },
  });
  await client.tournamentEntryMember.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournamentEntry.deleteMany({
    where: { tournamentId: fixture.tournamentId },
  });
  await client.tournament.delete({
    where: { id: fixture.tournamentId },
  });
  await client.community.delete({
    where: { id: fixture.communityId },
  });
  await client.game.delete({
    where: { id: fixture.gameId },
  });
  await client.user.delete({
    where: { id: fixture.creatorId },
  });
}

async function createAdminActor(withBracketPermission: boolean): Promise<AdminActor> {
  const client = db();
  const suffix = randomUUID().replace(/-/g, "");
  const permissionKeys = withBracketPermission
    ? ["admin.access", "tournaments.bracket.manage"]
    : ["admin.access"];

  for (const key of permissionKeys) {
    await client.permission.upsert({
      where: { key },
      create: { key, description: "Bracket generation integration permission" },
      update: {},
    });
  }

  const permissions = await client.permission.findMany({
    where: { key: { in: permissionKeys } },
    select: { id: true },
  });
  const user = await client.user.create({
    data: {
      email: "bracket-admin-" + suffix + "@example.test",
      displayName: "Bracket integration administrator",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });
  const teamMember = await client.teamMember.create({
    data: { userId: user.id, isActive: true },
  });
  const role = await client.role.create({
    data: {
      key: "E2E_BRACKET_ADMIN_" + suffix,
      name: "Bracket integration administrator",
      isSystem: false,
    },
  });
  await client.rolePermission.createMany({
    data: permissions.map((permission) => ({
      roleId: role.id,
      permissionId: permission.id,
    })),
  });
  await client.teamMemberRole.create({
    data: { teamMemberId: teamMember.id, roleId: role.id },
  });

  return { userId: user.id, teamMemberId: teamMember.id, roleId: role.id };
}

async function cleanupAdminActor(actor: AdminActor): Promise<void> {
  const client = db();
  await client.teamMemberRole.deleteMany({
    where: { teamMemberId: actor.teamMemberId },
  });
  await client.rolePermission.deleteMany({
    where: { roleId: actor.roleId },
  });
  await client.teamMember.delete({
    where: { id: actor.teamMemberId },
  });
  await client.role.delete({
    where: { id: actor.roleId },
  });
  await client.session.deleteMany({
    where: { userId: actor.userId },
  });
  await client.user.delete({
    where: { id: actor.userId },
  });
}

async function findOrCreateCiPlatformOwner(): Promise<CiPlatformOwner> {
  const client = db();
  const existing = await client.platformOwner.findUnique({
    where: { singleton: true },
    select: { userId: true },
  });
  if (existing) return { userId: existing.userId };

  try {
    const userId = await client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('mt_arena_ci_platform_owner_initialization'))`;

      const ownerAfterLock = await tx.platformOwner.findUnique({
        where: { singleton: true },
        select: { userId: true },
      });
      if (ownerAfterLock) return ownerAfterLock.userId;

      const user = await tx.user.create({
        data: {
          email: "bracket-ci-platform-owner-" + randomUUID().replace(/-/g, "") + "@example.test",
          displayName: "Isolated CI platform owner",
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
        },
        select: { id: true },
      });

      await tx.$executeRaw`
        INSERT INTO platform_owner_audits (
          id, action, actor_user_id, previous_owner_user_id,
          new_owner_user_id, reason, source_reference
        )
        VALUES (
          ${"bracket-owner-audit-" + randomUUID().replace(/-/g, "")},
          'INITIAL_ASSIGNMENT', NULL, NULL, ${user.id},
          'Initial platform owner for isolated bracket integration tests',
          'tournament-bracket-generation.integration.spec.ts'
        )
      `;

      await tx.platformOwner.create({
        data: { singleton: true, userId: user.id },
      });
      return user.id;
    });
    return { userId };
  } catch (error) {
    const isUniqueConflict = error !== null &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002";
    if (!isUniqueConflict) throw error;

    const concurrentOwner = await client.platformOwner.findUnique({
      where: { singleton: true },
      select: { userId: true },
    });
    if (concurrentOwner) return { userId: concurrentOwner.userId };
    throw error;
  }
}

async function cleanupCiPlatformOwner(_owner: CiPlatformOwner): Promise<void> {
  // The owner row and its initial audit are immutable, permanent records.
}

async function withAdminFixture(
  statuses: TournamentEntryStatus[],
  withBracketPermission: boolean,
  run: (fixture: Fixture, actor: AdminActor) => Promise<void>,
  options: { tournamentStatus?: TournamentStatus; startsAt?: Date } = {},
): Promise<void> {
  const fixture = await createFixture(statuses, options);
  let actor: AdminActor | null = null;
  try {
    actor = await createAdminActor(withBracketPermission);
    await run(fixture, actor);
  } finally {
    await cleanupFixture(fixture);
    if (actor) await cleanupAdminActor(actor);
  }
}

async function withOwnerFixture(
  statuses: TournamentEntryStatus[],
  run: (fixture: Fixture, owner: CiPlatformOwner) => Promise<void>,
): Promise<void> {
  const fixture = await createFixture(statuses);
  let owner: CiPlatformOwner | null = null;
  try {
    owner = await findOrCreateCiPlatformOwner();
    await run(fixture, owner);
  } finally {
    await cleanupFixture(fixture);
    if (owner) await cleanupCiPlatformOwner(owner);
  }
}

async function activeBracket(tournamentId: string) {
  return db().tournamentBracket.findFirstOrThrow({
    where: { tournamentId, status: "ACTIVE" },
  });
}

async function generate(fixture: Fixture, actorUserId: string, reason?: string) {
  return generateTournamentBracket({
    tournamentId: fixture.tournamentId,
    actorUserId,
    ...(reason === undefined ? {} : { reason }),
  });
}

test("eight registered entries use standard seeding and persist all progression links", async () => {
  await withAdminFixture(
    Array(8).fill("REGISTERED") as TournamentEntryStatus[],
    true,
    async (fixture, actor) => {
      const result = await generate(fixture, actor.userId);
      expect(result).toMatchObject({
        version: 1,
        entryCount: 8,
        roundCount: 3,
        matchCount: 7,
        byeCount: 0,
      });

      const bracket = await activeBracket(fixture.tournamentId);
      expect(bracket.seedingMethod).toBe("REGISTRATION_ORDER");
      expect(bracket.seedingSnapshot).toEqual(
        fixture.entryIds.map((entryId, index) => ({
          entryId,
          seed: index + 1,
        })),
      );

      const matches = await db().tournamentMatch.findMany({
        where: { bracketId: bracket.id },
        orderBy: [{ roundNumber: "asc" }, { matchNumber: "asc" }],
      });
      expect(matches).toHaveLength(7);
      expect(matches.filter((match) => match.roundNumber === 1).map((match) => [
        match.entryAId,
        match.entryBId,
      ])).toEqual([
        [fixture.entryIds[0], fixture.entryIds[7]],
        [fixture.entryIds[3], fixture.entryIds[4]],
        [fixture.entryIds[1], fixture.entryIds[6]],
        [fixture.entryIds[2], fixture.entryIds[5]],
      ]);
      expect(matches.every((match) => match.winnerEntryId === null)).toBe(true);

      const roundTwo = matches.filter((match) => match.roundNumber === 2);
      const roundThree = matches.find((match) => match.roundNumber === 3);
      for (const match of matches.filter((item) => item.roundNumber === 1)) {
        const destination = roundTwo[Math.floor((match.matchNumber - 1) / 2)];
        expect(match.nextMatchId).toBe(destination.id);
        expect(match.nextSlot).toBe(((match.matchNumber - 1) % 2) + 1);
      }
      for (const match of roundTwo) {
        expect(match.nextMatchId).toBe(roundThree?.id);
        expect(match.nextSlot).toBe(match.matchNumber);
      }
      expect(roundThree?.nextMatchId).toBeNull();
      expect(roundThree?.nextSlot).toBeNull();
    },
  );
});

test("five registered entries give seeds one, two and three BYEs into the correct second-round slots", async () => {
  await withAdminFixture(
    Array(5).fill("REGISTERED") as TournamentEntryStatus[],
    true,
    async (fixture, actor) => {
      const result = await generate(fixture, actor.userId);
      expect(result).toMatchObject({
        entryCount: 5,
        roundCount: 3,
        matchCount: 7,
        byeCount: 3,
      });

      const bracket = await activeBracket(fixture.tournamentId);
      const matches = await db().tournamentMatch.findMany({
        where: { bracketId: bracket.id },
        orderBy: [{ roundNumber: "asc" }, { matchNumber: "asc" }],
      });
      const firstRound = matches.filter((match) => match.roundNumber === 1);
      const byes = firstRound.filter((match) => match.status === "BYE");
      expect(byes.map((match) => match.matchNumber)).toEqual([1, 3, 4]);

      const secondRound = matches.filter((match) => match.roundNumber === 2);
      expect(secondRound[0]).toMatchObject({
        entryAId: fixture.entryIds[0],
        entryBId: null,
      });
      expect(secondRound[1]).toMatchObject({
        entryAId: fixture.entryIds[1],
        entryBId: fixture.entryIds[2],
      });

      const expectedDestinations = [
        { entryId: fixture.entryIds[0], nextSlot: 1, nextMatchId: secondRound[0].id },
        { entryId: fixture.entryIds[1], nextSlot: 1, nextMatchId: secondRound[1].id },
        { entryId: fixture.entryIds[2], nextSlot: 2, nextMatchId: secondRound[1].id },
      ];
      for (const expected of expectedDestinations) {
        const bye = byes.find((match) =>
          match.entryAId === expected.entryId || match.entryBId === expected.entryId,
        );
        expect(bye).toMatchObject({
          nextMatchId: expected.nextMatchId,
          nextSlot: expected.nextSlot,
          winnerEntryId: null,
        });
      }
    },
  );
});

test("PENDING_ROSTER, WITHDRAWN and DISQUALIFIED entries are excluded from the seeding snapshot", async () => {
  const statuses: TournamentEntryStatus[] = [
    "REGISTERED",
    "REGISTERED",
    "REGISTERED",
    "PENDING_ROSTER",
    "WITHDRAWN",
    "DISQUALIFIED",
  ];
  await withAdminFixture(statuses, true, async (fixture, actor) => {
    const result = await generate(fixture, actor.userId);
    expect(result.entryCount).toBe(3);
    const bracket = await activeBracket(fixture.tournamentId);
    expect(bracket.seedingSnapshot).toEqual(
      fixture.entryIds.slice(0, 3).map((entryId, index) => ({
        entryId,
        seed: index + 1,
      })),
    );
    expect(await db().tournamentMatch.count({
      where: { bracketId: bracket.id },
    })).toBe(3);
  });
});

test("generation is rejected before registration is closed", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await expect(generate(fixture, actor.userId)).rejects.toThrow(
        "BRACKET_REGISTRATION_NOT_CLOSED",
      );
    },
    { tournamentStatus: "REGISTRATION_OPEN" },
  );
});

test("generation is rejected after the tournament start time", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await expect(generate(fixture, actor.userId)).rejects.toThrow(
        "BRACKET_TOURNAMENT_ALREADY_STARTED",
      );
    },
    { startsAt: new Date(Date.now() - 1_000) },
  );
});

test("generation is rejected with fewer than two eligible entries", async () => {
  await withAdminFixture(
    ["REGISTERED", "PENDING_ROSTER", "WITHDRAWN", "DISQUALIFIED"],
    true,
    async (fixture, actor) => {
      await expect(generate(fixture, actor.userId)).rejects.toThrow(
        "BRACKET_MINIMUM_ENTRIES_NOT_MET",
      );
    },
  );
});

test("admin.access alone does not grant bracket generation permission", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    false,
    async (fixture, actor) => {
      await expect(generate(fixture, actor.userId)).rejects.toThrow(
        "BRACKET_PERMISSION_DENIED",
      );
    },
  );
});

test("tournaments.bracket.manage grants bracket generation permission", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await expect(generate(fixture, actor.userId)).resolves.toMatchObject({
        entryCount: 2,
        roundCount: 1,
        matchCount: 1,
      });
    },
  );
});

test("the configured PlatformOwner singleton is authorized without an OWNER TeamMember role and is preserved", async () => {
  await withOwnerFixture(
    ["REGISTERED", "REGISTERED"],
    async (fixture, owner) => {
      const before = await db().platformOwner.findUniqueOrThrow({
        where: { singleton: true },
      });
      expect(before.userId).toBe(owner.userId);

      const membership = await db().teamMember.findUnique({
        where: { userId: owner.userId },
        select: { roles: { select: { role: { select: { key: true } } } } },
      });
      expect(membership?.roles.some(({ role }) => role.key === "OWNER") ?? false).toBe(false);

      await expect(generate(fixture, owner.userId)).resolves.toMatchObject({
        entryCount: 2,
        matchCount: 1,
      });
      expect(await db().platformOwner.findUnique({
        where: { singleton: true },
      })).toMatchObject({ userId: owner.userId });
    },
  );
});

test("a second active bracket is rejected when no regeneration reason is supplied", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await generate(fixture, actor.userId);
      await expect(generate(fixture, actor.userId)).rejects.toThrow(
        "BRACKET_REGENERATION_REASON_REQUIRED",
      );
      expect(await db().tournamentBracket.count({
        where: { tournamentId: fixture.tournamentId, status: "ACTIVE" },
      })).toBe(1);
    },
  );
});

test("regeneration supersedes the prior version, links history and audits without returning the reason", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED", "REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await generate(fixture, actor.userId);
      const previous = await activeBracket(fixture.tournamentId);
      const reason = "Corrected registration ordering before tournament start";
      const result = await generate(fixture, actor.userId, reason);

      expect(result).not.toHaveProperty("reason");
      const current = await activeBracket(fixture.tournamentId);
      const superseded = await db().tournamentBracket.findUniqueOrThrow({
        where: { id: previous.id },
      });
      expect(superseded).toMatchObject({
        status: "SUPERSEDED",
        supersededByBracketId: current.id,
        supersessionReason: reason,
        supersededByUserId: actor.userId,
      });

      const audit = await db().auditLog.findFirstOrThrow({
        where: {
          targetType: "TOURNAMENT_BRACKET",
          targetId: current.id,
          action: "TOURNAMENT_BRACKET_REGENERATED",
        },
      });
      expect(audit).toMatchObject({
        actorUserId: actor.userId,
        outcome: "SUCCESS",
      });
      expect(audit.metadata).toMatchObject({
        previousVersion: previous.version,
        regenerationReason: reason,
      });
      expect(await db().tournamentBracket.count({
        where: { tournamentId: fixture.tournamentId, status: "ACTIVE" },
      })).toBe(1);
    },
  );
});

test("empty and whitespace-only regeneration reasons are rejected", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await generate(fixture, actor.userId);
      for (const reason of ["", "   ", "\n\t "]) {
        await expect(generate(fixture, actor.userId, reason)).rejects.toThrow(
          "BRACKET_REGENERATION_REASON_REQUIRED",
        );
      }
      expect(await db().tournamentBracket.count({
        where: { tournamentId: fixture.tournamentId },
      })).toBe(1);
    },
  );
});

test("regeneration reasons longer than 500 characters are rejected", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await generate(fixture, actor.userId);
      await expect(generate(fixture, actor.userId, "x".repeat(501))).rejects.toThrow(
        "BRACKET_REASON_TOO_LONG",
      );
      expect(await db().tournamentBracket.count({
        where: { tournamentId: fixture.tournamentId },
      })).toBe(1);
    },
  );
});

test("regeneration is rejected after the tournament has started", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await generate(fixture, actor.userId);
      await db().tournament.update({
        where: { id: fixture.tournamentId },
        data: { startsAt: new Date(Date.now() - 1_000) },
      });
      await expect(generate(fixture, actor.userId, "Late correction")).rejects.toThrow(
        "BRACKET_TOURNAMENT_ALREADY_STARTED",
      );
    },
  );
});

test("regeneration is rejected after a bracket match enters IN_PROGRESS", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await generate(fixture, actor.userId);
      const bracket = await activeBracket(fixture.tournamentId);
      await db().tournamentMatch.updateMany({
        where: { bracketId: bracket.id },
        data: { status: "IN_PROGRESS", startedAt: new Date() },
      });
      await expect(generate(fixture, actor.userId, "Attempt after match start")).rejects.toThrow(
        "BRACKET_REGENERATION_LOCKED",
      );
    },
  );
});

test("regeneration is rejected after a bracket match is COMPLETED", async () => {
  await withAdminFixture(
    ["REGISTERED", "REGISTERED"],
    true,
    async (fixture, actor) => {
      await generate(fixture, actor.userId);
      const bracket = await activeBracket(fixture.tournamentId);
      await db().tournamentMatch.updateMany({
        where: { bracketId: bracket.id },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
      await expect(generate(fixture, actor.userId, "Attempt after match completion")).rejects.toThrow(
        "BRACKET_REGENERATION_LOCKED",
      );
    },
  );
});

test("two concurrent generation requests leave one active seven-match bracket and one generation audit", async () => {
  await withAdminFixture(
    Array(8).fill("REGISTERED") as TournamentEntryStatus[],
    true,
    async (fixture, actor) => {
      const results = await Promise.allSettled([
        generate(fixture, actor.userId),
        generate(fixture, actor.userId),
      ]);
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);

      const active = await db().tournamentBracket.findMany({
        where: { tournamentId: fixture.tournamentId, status: "ACTIVE" },
      });
      expect(active).toHaveLength(1);
      expect(await db().tournamentMatch.count({
        where: { bracketId: active[0].id },
      })).toBe(7);
      expect(await db().auditLog.count({
        where: {
          targetType: "TOURNAMENT_BRACKET",
          targetId: active[0].id,
          action: "TOURNAMENT_BRACKET_GENERATED",
          outcome: "SUCCESS",
        },
      })).toBe(1);
    },
  );
});
