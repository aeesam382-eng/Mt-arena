import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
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
test.skip(!hasIsolatedCiDatabase, "Requires the isolated local mt_arena_ci database.");
const prisma = hasIsolatedCiDatabase ? new PrismaClient() : null;

test.afterAll(async () => { await prisma?.$disconnect(); });

const adminPaths = ["/admin", "/admin/tournaments", "/admin/business", "/admin/team"];

async function createSignedInPlayer(context: import("@playwright/test").BrowserContext) {
  if (!prisma) throw new Error("The isolated CI database is unavailable.");
  const email = `admin-guard-${randomUUID()}@example.test`;
  const user = await prisma.user.create({
    data: { email, displayName: "Admin Guard Test", status: "ACTIVE", emailVerifiedAt: new Date() },
  });
  const session = createSessionToken();
  await prisma.session.create({ data: { userId: user.id, tokenHash: session.tokenHash, expiresAt: session.expiresAt } });
  await context.addCookies([{
    name: "mtarena_session",
    value: session.token,
    url: "http://127.0.0.1:3000",
    httpOnly: true,
    sameSite: "Lax",
  }]);
  return user;
}

test.describe("server-side admin route authorization", () => {
  test("unauthenticated visitors cannot view any admin page", async ({ page }) => {
    for (const path of adminPaths) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
  });

  test("a signed-in PLAYER is denied every admin page", async ({ page, context }) => {
    if (!prisma) throw new Error("The isolated CI database is unavailable.");
    const user = await createSignedInPlayer(context);
    try {
      for (const path of adminPaths) {
        const response = await page.goto(path);
        expect(response?.status()).toBe(404);
      }
    } finally {
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
      await context.clearCookies();
    }
  });

  test("an inactive team membership does not grant admin access", async ({ page, context }) => {
    if (!prisma) throw new Error("The isolated CI database is unavailable.");
    const user = await createSignedInPlayer(context);
    const team = await prisma.teamMember.create({ data: { userId: user.id, isActive: false } });
    try {
      const response = await page.goto("/admin");
      expect(response?.status()).toBe(404);
    } finally {
      await prisma.teamMember.delete({ where: { id: team.id } });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
      await context.clearCookies();
    }
  });


  test("an active ADMIN role with admin.access can access admin", async ({ page, context }) => {
    if (!prisma) throw new Error("The isolated CI database is unavailable.");
    const user = await createSignedInPlayer(context);
    const team = await prisma.teamMember.create({ data: { userId: user.id, isActive: true } });
    let createdPermission = false;
    let createdRole = false;
    let createdRolePermission = false;
    let permission = await prisma.permission.findUnique({ where: { key: "admin.access" } });
    let role = await prisma.role.findUnique({ where: { key: "ADMIN" } });

    if (!permission) {
      permission = await prisma.permission.create({
        data: { key: "admin.access", description: "Administrative access for isolated CI authorization tests" },
      });
      createdPermission = true;
    }
    if (!role) {
      role = await prisma.role.create({
        data: { key: "ADMIN", name: "Admin", description: "Isolated CI authorization fixture", isSystem: true },
      });
      createdRole = true;
    }

    const existingGrant = await prisma.rolePermission.findUnique({
      where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
    });

    try {
      if (!existingGrant) {
        await prisma.rolePermission.create({
          data: { roleId: role.id, permissionId: permission.id },
        });
        createdRolePermission = true;
      }
      await prisma.teamMemberRole.create({ data: { teamMemberId: team.id, roleId: role.id } });
      const response = await page.goto("/admin");
      expect(response?.status()).toBe(200);
    } finally {
      await prisma.teamMemberRole.deleteMany({ where: { teamMemberId: team.id, roleId: role.id } });
      await prisma.teamMember.delete({ where: { id: team.id } });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
      if (createdRolePermission) {
        await prisma.rolePermission.delete({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        });
      }
      if (createdRole) await prisma.role.delete({ where: { id: role.id } });
      if (createdPermission) await prisma.permission.delete({ where: { id: permission.id } });
      await context.clearCookies();
    }
  });

  test("an explicit DENY override blocks admin.access despite a role grant", async ({ page, context }) => {
    if (!prisma) throw new Error("The isolated CI database is unavailable.");
    const user = await createSignedInPlayer(context);
    const team = await prisma.teamMember.create({ data: { userId: user.id, isActive: true } });
    const suffix = randomUUID();
    let createdPermission = false;
    let permission = await prisma.permission.findUnique({ where: { key: "admin.access" } });
    if (!permission) {
      permission = await prisma.permission.create({
        data: { key: "admin.access", description: "Administrative access for isolated CI authorization tests" },
      });
      createdPermission = true;
    }
    const role = await prisma.role.create({
      data: { key: `DENY_TEST_${suffix}`, name: "Deny Test", description: "Isolated CI authorization fixture" },
    });

    try {
      await prisma.rolePermission.create({
        data: { roleId: role.id, permissionId: permission.id },
      });
      await prisma.teamMemberRole.create({ data: { teamMemberId: team.id, roleId: role.id } });
      await prisma.teamMemberPermission.create({
        data: { teamMemberId: team.id, permissionId: permission.id, effect: "DENY", reason: "Isolated CI DENY precedence test" },
      });
      const response = await page.goto("/admin");
      expect(response?.status()).toBe(404);
    } finally {
      await prisma.teamMemberPermission.deleteMany({ where: { teamMemberId: team.id } });
      await prisma.teamMemberRole.deleteMany({ where: { teamMemberId: team.id } });
      await prisma.teamMember.delete({ where: { id: team.id } });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
      await prisma.role.delete({ where: { id: role.id } });
      if (createdPermission) await prisma.permission.delete({ where: { id: permission.id } });
      await context.clearCookies();
    }
  });

  test("an active team member with the real OWNER role can access admin", async ({ page, context }) => {
    if (!prisma) throw new Error("The isolated CI database is unavailable.");
    const user = await createSignedInPlayer(context);
    const team = await prisma.teamMember.create({ data: { userId: user.id, isActive: true } });
    let createdOwnerRole = false;
    let ownerRole = await prisma.role.findUnique({ where: { key: "OWNER" } });

    if (!ownerRole) {
      ownerRole = await prisma.role.create({
        data: { key: "OWNER", name: "Owner", description: "Isolated CI authorization fixture", isSystem: true },
      });
      createdOwnerRole = true;
    }

    try {
      await prisma.teamMemberRole.create({
        data: { teamMemberId: team.id, roleId: ownerRole.id },
      });

      const response = await page.goto("/admin");
      expect(response?.status()).toBe(200);
    } finally {
      await prisma.teamMemberRole.deleteMany({ where: { teamMemberId: team.id, roleId: ownerRole.id } });
      await prisma.teamMember.delete({ where: { id: team.id } });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
      if (createdOwnerRole) {
        await prisma.role.delete({ where: { id: ownerRole.id } });
      }
      await context.clearCookies();
    }
  });
});
