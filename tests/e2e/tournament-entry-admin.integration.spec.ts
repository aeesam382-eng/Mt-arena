import { randomUUID } from "node:crypto";
import { PrismaClient, type TournamentEntryStatus, type TournamentStatus } from "@prisma/client";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createSessionToken } from "../../src/lib/auth-security";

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
  suffix: string;
  creatorId: string;
  playerId: string;
  gameId: string;
  communityId: string;
  tournamentId: string;
  entryId: string;
};

type AdminActor = { userId: string; teamMemberId: string; roleId: string };
type OwnerActor = { userId: string; temporary: null | { teamMemberId: string; roleId: string } };

function db(): PrismaClient {
  if (!prisma) throw new Error("The isolated local mt_arena_ci database is required.");
  return prisma;
}

async function createFixture(options: {
  entryStatus?: TournamentEntryStatus;
  tournamentStatus?: TournamentStatus;
  capacity?: number;
} = {}): Promise<Fixture> {
  const client = db();
  const suffix = "entry-admin-" + randomUUID();
  const creator = await client.user.create({
    data: { email: suffix + "-creator@example.test", displayName: "Tournament fixture creator", status: "ACTIVE", emailVerifiedAt: new Date() },
  });
  const player = await client.user.create({
    data: { email: suffix + "-player@example.test", displayName: "Tournament fixture player", status: "ACTIVE", emailVerifiedAt: new Date() },
  });
  const game = await client.game.create({
    data: { slug: suffix, name: "Entry administration fixture", isEnabled: true },
  });
  const community = await client.community.create({
    data: { gameId: game.id, slug: suffix, name: "Entry administration fixture", isEnabled: true },
  });
  const now = Date.now();
  const tournament = await client.tournament.create({
    data: {
      communityId: community.id,
      createdById: creator.id,
      titleEn: "Entry administration integration fixture",
      titleAr: "اختبار تكامل إدارة المشاركة",
      descriptionEn: "Temporary isolated integration fixture",
      descriptionAr: "بيانات اختبار مؤقتة ومعزولة",
      format: "SOLO",
      capacity: options.capacity ?? 2,
      status: options.tournamentStatus ?? "REGISTRATION_OPEN",
      publishedAt: new Date(now - 60_000),
      registrationOpensAt: new Date(now - 60_000),
      registrationClosesAt: new Date(now + 3_600_000),
      startsAt: new Date(now + 7_200_000),
    },
  });
  const entry = await client.tournamentEntry.create({
    data: { tournamentId: tournament.id, status: options.entryStatus ?? "REGISTERED" },
  });
  await client.tournamentEntryMember.create({
    data: {
      entryId: entry.id,
      tournamentId: tournament.id,
      userId: player.id,
      role: "CAPTAIN",
      status: "ACCEPTED",
      respondedAt: new Date(),
    },
  });
  return {
    suffix,
    creatorId: creator.id,
    playerId: player.id,
    gameId: game.id,
    communityId: community.id,
    tournamentId: tournament.id,
    entryId: entry.id,
  };
}

async function cleanupFixture(fixture: Fixture): Promise<void> {
  const client = db();
  await client.championReservation.deleteMany({
    where: { OR: [{ sourceTournamentId: fixture.tournamentId }, { targetTournamentId: fixture.tournamentId }] },
  });
  await client.auditLog.deleteMany({ where: { targetType: "TOURNAMENT_ENTRY", targetId: fixture.entryId } });
  await client.tournamentEntryMember.deleteMany({ where: { tournamentId: fixture.tournamentId } });
  await client.tournamentEntry.deleteMany({ where: { tournamentId: fixture.tournamentId } });
  await client.tournament.delete({ where: { id: fixture.tournamentId } });
  await client.community.delete({ where: { id: fixture.communityId } });
  await client.game.delete({ where: { id: fixture.gameId } });
  await client.user.deleteMany({ where: { id: { in: [fixture.creatorId, fixture.playerId] } } });
}

async function createAdminActor(withManagePermission: boolean): Promise<AdminActor> {
  const client = db();
  const suffix = randomUUID().replace(/-/g, "");
  const keys = withManagePermission ? ["admin.access", "tournaments.entries.manage"] : ["admin.access"];
  for (const key of keys) {
    await client.permission.upsert({
      where: { key },
      create: key === "tournaments.entries.manage"
        ? { key, description: "Manage tournament entry disqualification and reinstatement" }
        : { key },
      update: {},
    });
  }
  const permissions = await client.permission.findMany({ where: { key: { in: keys } }, select: { id: true, key: true } });

  const user = await client.user.create({
    data: { email: "entry-admin-" + suffix + "@example.test", displayName: "Entry administration actor", status: "ACTIVE", emailVerifiedAt: new Date() },
  });
  const teamMember = await client.teamMember.create({ data: { userId: user.id, isActive: true } });
  const role = await client.role.create({
    data: { key: "E2E_ENTRY_ADMIN_" + suffix, name: "Entry admin integration fixture", isSystem: false },
  });
  await client.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  });
  await client.teamMemberRole.create({ data: { teamMemberId: teamMember.id, roleId: role.id } });
  return { userId: user.id, teamMemberId: teamMember.id, roleId: role.id };
}

async function cleanupAdminActor(actor: AdminActor): Promise<void> {
  const client = db();
  await client.teamMemberRole.deleteMany({ where: { teamMemberId: actor.teamMemberId } });
  await client.rolePermission.deleteMany({ where: { roleId: actor.roleId } });
  await client.teamMember.delete({ where: { id: actor.teamMemberId } });
  await client.role.delete({ where: { id: actor.roleId } });
  await client.session.deleteMany({ where: { userId: actor.userId } });
  await client.user.delete({ where: { id: actor.userId } });
}

async function findOrCreateCiOwner(): Promise<OwnerActor> {
  const client = db();
  const existing = await client.teamMember.findFirst({
    where: {
      isActive: true,
      roles: { some: { role: { key: "OWNER" } } },
      user: { status: "ACTIVE", emailVerifiedAt: { not: null } },
    },
    select: { userId: true },
  });
  if (existing) return { userId: existing.userId, temporary: null };

  let ownerRole = await client.role.findUnique({ where: { key: "OWNER" }, select: { id: true } });
  if (!ownerRole) {
    ownerRole = await client.role.create({
      data: { key: "OWNER", name: "Owner", isSystem: true },
      select: { id: true },
    });
  }
  const suffix = randomUUID().replace(/-/g, "");
  const user = await client.user.create({
    data: {
      email: "entry-admin-ci-owner-" + suffix + "@example.test",
      displayName: "Isolated CI owner fixture",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });
  const teamMember = await client.teamMember.create({
    data: { userId: user.id, isActive: true },
  });
  await client.teamMemberRole.create({
    data: { teamMemberId: teamMember.id, roleId: ownerRole.id },
  });
  return {
    userId: user.id,
    temporary: { teamMemberId: teamMember.id, roleId: ownerRole.id },
  };
}

async function cleanupCiOwner(owner: OwnerActor): Promise<void> {
  if (!owner.temporary) return;
  const client = db();
  await client.teamMemberRole.deleteMany({
    where: { teamMemberId: owner.temporary.teamMemberId, roleId: owner.temporary.roleId },
  });
  await client.teamMember.delete({ where: { id: owner.temporary.teamMemberId } });
  await client.session.deleteMany({ where: { userId: owner.userId } });
  await client.user.delete({ where: { id: owner.userId } });
}

async function signIn(context: BrowserContext, userId: string): Promise<string> {
  const session = createSessionToken();
  const created = await db().session.create({
    data: { userId, tokenHash: session.tokenHash, expiresAt: session.expiresAt },
  });
  await context.addCookies([{
    name: "mtarena_session",
    value: session.token,
    url: "http://localhost:3000",
    httpOnly: true,
    sameSite: "Lax",
  }]);
  return created.id;
}

async function cleanupSession(context: BrowserContext, sessionId: string): Promise<void> {
  await db().session.deleteMany({ where: { id: sessionId } });
  await context.clearCookies();
}

async function submitAction(
  page: Page,
  entryId: string,
  action: "DISQUALIFY" | "REINSTATE",
  reason?: string,
  includeCsrf = true,
) {
  const headers: Record<string, string> = {
    origin: "http://localhost:3000",
    "sec-fetch-site": "same-origin",
    "content-type": "application/json",
  };
  if (includeCsrf) headers["x-mt-arena-csrf"] = "1";
  return page.request.post("http://localhost:3000/api/admin/tournament-entries/" + encodeURIComponent(entryId) + "/status", {
    headers,
    data: action === "DISQUALIFY" ? { action, reason } : { action },
  });
}

async function auditRows(entryId: string) {
  return db().auditLog.findMany({
    where: { targetType: "TOURNAMENT_ENTRY", targetId: entryId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

async function createDisqualificationHistory(fixture: Fixture, previousStatus: string, reason: string | null = "Original disqualification reason") {
  await db().tournamentEntry.update({ where: { id: fixture.entryId }, data: { status: "DISQUALIFIED" } });
  await db().auditLog.create({
    data: {
      actorUserId: fixture.creatorId,
      action: "TOURNAMENT_ENTRY_DISQUALIFIED",
      targetType: "TOURNAMENT_ENTRY",
      targetId: fixture.entryId,
      outcome: "SUCCESS",
      metadata: { previousStatus, nextStatus: "DISQUALIFIED", reason },
    },
  });
}

test.describe("tournament entry administration API and public visibility", () => {
  test("admin.access without tournaments.entries.manage is denied without writes", async ({ page, context }) => {
    const fixture = await createFixture();
    const actor = await createAdminActor(false);
    let sessionId = "";
    try {
      sessionId = await signIn(context, actor.userId);
      const response = await submitAction(page, fixture.entryId, "DISQUALIFY", "Permission boundary test");
      expect(response.status()).toBe(403);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "REGISTERED" });
      expect(await auditRows(fixture.entryId)).toHaveLength(0);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });

  test("tournaments.entries.manage can disqualify an entry and records the complete audit", async ({ page, context }) => {
    const fixture = await createFixture();
    const actor = await createAdminActor(true);
    let sessionId = "";
    const reason = "Verified rule violation during check-in";
    try {
      sessionId = await signIn(context, actor.userId);
      const response = await submitAction(page, fixture.entryId, "DISQUALIFY", reason);
      expect(response.status()).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ status: "DISQUALIFIED" });
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "DISQUALIFIED" });
      const logs = await auditRows(fixture.entryId);
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({
        actorUserId: actor.userId,
        action: "TOURNAMENT_ENTRY_DISQUALIFIED",
        targetType: "TOURNAMENT_ENTRY",
        targetId: fixture.entryId,
        outcome: "SUCCESS",
        metadata: { previousStatus: "REGISTERED", nextStatus: "DISQUALIFIED", reason },
      });
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });

  test("an existing CI owner or isolated temporary OWNER fixture can manage entries", async ({ page, context }) => {
    const fixture = await createFixture();
    let owner: OwnerActor | null = null;
    let sessionId = "";
    try {
      owner = await findOrCreateCiOwner();
      sessionId = await signIn(context, owner.userId);
      const response = await submitAction(page, fixture.entryId, "DISQUALIFY", "OWNER authorization integration test");
      expect(response.status()).toBe(200);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "DISQUALIFIED" });
      expect(await auditRows(fixture.entryId)).toMatchObject([
        { actorUserId: owner.userId, action: "TOURNAMENT_ENTRY_DISQUALIFIED", outcome: "SUCCESS" },
      ]);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      if (owner) await cleanupCiOwner(owner);
      await cleanupFixture(fixture);
    }
  });

  test("a request without a valid CSRF marker is denied without writes", async ({ page, context }) => {
    const fixture = await createFixture();
    const actor = await createAdminActor(true);
    let sessionId = "";
    try {
      sessionId = await signIn(context, actor.userId);
      const response = await submitAction(page, fixture.entryId, "DISQUALIFY", "CSRF integration test", false);
      expect(response.status()).toBe(403);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "REGISTERED" });
      expect(await auditRows(fixture.entryId)).toHaveLength(0);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });

  for (const initialStatus of ["REGISTERED", "PENDING_ROSTER"] as const) {
    test("disqualification from " + initialStatus + " frees the active seat and records its original status", async ({ page, context }) => {
      const fixture = await createFixture({ entryStatus: initialStatus, capacity: 1 });
      const actor = await createAdminActor(true);
      let sessionId = "";
      try {
        sessionId = await signIn(context, actor.userId);
        const reason = initialStatus + " disqualification reason";
        const response = await submitAction(page, fixture.entryId, "DISQUALIFY", reason);
        expect(response.status()).toBe(200);
        expect(await db().tournamentEntry.count({
          where: { tournamentId: fixture.tournamentId, status: { in: ["REGISTERED", "PENDING_ROSTER"] } },
        })).toBe(0);
        const logs = await auditRows(fixture.entryId);
        expect(logs[0]?.metadata).toEqual({ previousStatus: initialStatus, nextStatus: "DISQUALIFIED", reason });
      } finally {
        if (sessionId) await cleanupSession(context, sessionId);
        await cleanupAdminActor(actor);
        await cleanupFixture(fixture);
      }
    });
  }

  test("an empty disqualification reason is rejected without an audit record", async ({ page, context }) => {
    const fixture = await createFixture();
    const actor = await createAdminActor(true);
    let sessionId = "";
    try {
      sessionId = await signIn(context, actor.userId);
      const response = await submitAction(page, fixture.entryId, "DISQUALIFY", "   ");
      expect(response.status()).toBe(400);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "REGISTERED" });
      expect(await auditRows(fixture.entryId)).toHaveLength(0);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });

  test("an unsupported entry state cannot be disqualified or audited", async ({ page, context }) => {
    const fixture = await createFixture({ entryStatus: "WITHDRAWN" });
    const actor = await createAdminActor(true);
    let sessionId = "";
    try {
      sessionId = await signIn(context, actor.userId);
      const response = await submitAction(page, fixture.entryId, "DISQUALIFY", "Unsupported state test");
      expect(response.status()).toBe(409);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "WITHDRAWN" });
      expect(await auditRows(fixture.entryId)).toHaveLength(0);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });

  for (const previousStatus of ["REGISTERED", "PENDING_ROSTER"] as const) {
    test("reinstatement restores the exact prior " + previousStatus + " state and audits a null reason", async ({ page, context }) => {
      const fixture = await createFixture({ capacity: 2 });
      const actor = await createAdminActor(true);
      let sessionId = "";
      try {
        await createDisqualificationHistory(fixture, previousStatus, "Preserve the original reason");
        sessionId = await signIn(context, actor.userId);
        const response = await submitAction(page, fixture.entryId, "REINSTATE");
        expect(response.status()).toBe(200);
        expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: previousStatus });
        const logs = await auditRows(fixture.entryId);
        expect(logs).toHaveLength(2);
        expect(logs[0].metadata).toEqual({ previousStatus, nextStatus: "DISQUALIFIED", reason: "Preserve the original reason" });
        expect(logs[1]).toMatchObject({
          actorUserId: actor.userId,
          action: "TOURNAMENT_ENTRY_REINSTATED",
          outcome: "SUCCESS",
          metadata: { previousStatus: "DISQUALIFIED", nextStatus: previousStatus, reason: null },
        });
      } finally {
        if (sessionId) await cleanupSession(context, sessionId);
        await cleanupAdminActor(actor);
        await cleanupFixture(fixture);
      }
    });
  }

  test("reinstatement is rejected when disqualification history is missing or corrupted", async ({ page, context }) => {
    const fixture = await createFixture();
    const actor = await createAdminActor(true);
    let sessionId = "";
    try {
      await db().tournamentEntry.update({ where: { id: fixture.entryId }, data: { status: "DISQUALIFIED" } });
      sessionId = await signIn(context, actor.userId);
      const missing = await submitAction(page, fixture.entryId, "REINSTATE");
      expect(missing.status()).toBe(409);
      expect(await auditRows(fixture.entryId)).toHaveLength(0);

      await db().auditLog.create({
        data: {
          actorUserId: fixture.creatorId,
          action: "TOURNAMENT_ENTRY_DISQUALIFIED",
          targetType: "TOURNAMENT_ENTRY",
          targetId: fixture.entryId,
          outcome: "SUCCESS",
          metadata: { previousStatus: "WITHDRAWN", nextStatus: "DISQUALIFIED", reason: "Corrupted history" },
        },
      });
      const corrupted = await submitAction(page, fixture.entryId, "REINSTATE");
      expect(corrupted.status()).toBe(409);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "DISQUALIFIED" });
      expect(await auditRows(fixture.entryId)).toHaveLength(1);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });


  test("reinstatement is rejected once the scheduled start time has passed", async ({ page, context }) => {
    const fixture = await createFixture();
    const actor = await createAdminActor(true);
    let sessionId = "";
    try {
      await db().tournament.update({
        where: { id: fixture.tournamentId },
        data: {
          registrationOpensAt: new Date(Date.now() - 3_600_000),
          registrationClosesAt: new Date(Date.now() - 1_800_000),
          startsAt: new Date(Date.now() - 1_000),
        },
      });
      await createDisqualificationHistory(fixture, "REGISTERED");
      sessionId = await signIn(context, actor.userId);
      const response = await submitAction(page, fixture.entryId, "REINSTATE");
      expect(response.status()).toBe(409);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "DISQUALIFIED" });
      expect(await auditRows(fixture.entryId)).toHaveLength(1);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });

  for (const status of ["IN_PROGRESS", "CANCELLED", "COMPLETED"] as const) {
    test("reinstatement is rejected when the tournament is " + status, async ({ page, context }) => {
      const fixture = await createFixture({ tournamentStatus: status });
      const actor = await createAdminActor(true);
      let sessionId = "";
      try {
        await createDisqualificationHistory(fixture, "REGISTERED");
        sessionId = await signIn(context, actor.userId);
        const response = await submitAction(page, fixture.entryId, "REINSTATE");
        expect(response.status()).toBe(409);
        expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "DISQUALIFIED" });
        expect(await auditRows(fixture.entryId)).toHaveLength(1);
      } finally {
        if (sessionId) await cleanupSession(context, sessionId);
        await cleanupAdminActor(actor);
        await cleanupFixture(fixture);
      }
    });
  }

  test("reinstatement is rejected when active champion reservations occupy the remaining capacity", async ({ page, context }) => {
    const fixture = await createFixture({ capacity: 2 });
    const actor = await createAdminActor(true);
    let sessionId = "";
    try {
      await createDisqualificationHistory(fixture, "REGISTERED");
      await db().tournamentEntry.create({ data: { tournamentId: fixture.tournamentId, status: "REGISTERED" } });
      await db().championReservation.create({
        data: {
          idempotencyKey: fixture.suffix + "-reservation",
          sourceTournamentId: fixture.tournamentId,
          targetTournamentId: fixture.tournamentId,
          communityId: fixture.communityId,
          slotNumber: 1,
          winningUserId: fixture.playerId,
          rosterUserIds: [fixture.playerId],
          status: "RESERVED",
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });
      sessionId = await signIn(context, actor.userId);
      const response = await submitAction(page, fixture.entryId, "REINSTATE");
      expect(response.status()).toBe(409);
      expect(await db().tournamentEntry.findUniqueOrThrow({ where: { id: fixture.entryId } })).toMatchObject({ status: "DISQUALIFIED" });
      expect(await auditRows(fixture.entryId)).toHaveLength(1);
    } finally {
      if (sessionId) await cleanupSession(context, sessionId);
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });

  test("the disqualification reason is visible only to the accepted entry owner", async ({ page, context, browser }) => {
    const fixture = await createFixture();
    const actor = await createAdminActor(true);
    const other = await db().user.create({
      data: { email: "entry-admin-other-" + randomUUID() + "@example.test", displayName: "Other tournament member", status: "ACTIVE", emailVerifiedAt: new Date() },
    });
    let adminSessionId = "";
    let ownerSessionId = "";
    let otherSessionId = "";
    try {
      adminSessionId = await signIn(context, actor.userId);
      const reason = "Private reason for the accepted entry owner";
      const response = await submitAction(page, fixture.entryId, "DISQUALIFY", reason);
      expect(response.status()).toBe(200);
      await cleanupSession(context, adminSessionId);
      adminSessionId = "";

      ownerSessionId = await signIn(context, fixture.playerId);
      await page.goto("http://localhost:3000/tournaments/" + encodeURIComponent(fixture.tournamentId));
      await expect(page.getByText(reason, { exact: false })).toBeVisible();

      await cleanupSession(context, ownerSessionId);
      ownerSessionId = "";
      const otherContext = await browser.newContext();
      try {
        otherSessionId = await signIn(otherContext, other.id);
        const otherPage = await otherContext.newPage();
        await otherPage.goto("http://localhost:3000/tournaments/" + encodeURIComponent(fixture.tournamentId));
        await expect(otherPage.getByText(reason, { exact: false })).toHaveCount(0);
        await cleanupSession(otherContext, otherSessionId);
        otherSessionId = "";
      } finally {
        if (otherSessionId) await cleanupSession(otherContext, otherSessionId);
        await otherContext.close();
      }

      const guestContext = await browser.newContext();
      try {
        const guestPage = await guestContext.newPage();
        await guestPage.goto("http://localhost:3000/tournaments/" + encodeURIComponent(fixture.tournamentId));
        await expect(guestPage.getByText(reason, { exact: false })).toHaveCount(0);
      } finally {
        await guestContext.close();
      }
    } finally {
      if (adminSessionId) await cleanupSession(context, adminSessionId);
      if (ownerSessionId) await cleanupSession(context, ownerSessionId);
      if (otherSessionId) await db().session.deleteMany({ where: { userId: other.id } });
      await db().user.delete({ where: { id: other.id } });
      await cleanupAdminActor(actor);
      await cleanupFixture(fixture);
    }
  });
});
