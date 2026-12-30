import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";

const prisma = new PrismaClient();
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const PAYOUT_API = "/api/admin/rewards/payouts";
const OWNER_FIXTURE_ERROR =
  "PAYOUT_E2E_REQUIRES_AN_UNCONFIGURED_PLATFORM_OWNER_FIXTURE";

function isIsolatedCiDatabase(): boolean {
  if (process.env.CI !== "true") return false;
  const raw = process.env.DATABASE_URL;
  if (!raw) return false;

  try {
    const url = new URL(raw);
    const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "::1"].includes(hostname) &&
      database === "mt_arena_ci"
    );
  } catch {
    return false;
  }
}

test.beforeEach(() => {
  test.skip(
    !isIsolatedCiDatabase(),
    "Payout E2E tests require CI=true and the isolated localhost mt_arena_ci database.",
  );
});

type Cleanup = () => Promise<void>;

type IdentityFixture = {
  userId: string;
  sessionToken: string;
  context: BrowserContext;
  page: Page;
  cleanup: Cleanup;
};

async function createIdentity(
  context: BrowserContext,
  options: { withAdminAccess: boolean },
): Promise<IdentityFixture> {
  const created: {
    userId?: string;
    sessionId?: string;
    communityMemberId?: string;
    teamMemberId?: string;
    teamMemberRoleCreated?: boolean;
    rolePermissionCreated?: boolean;
    roleCreated?: boolean;
    permissionCreated?: boolean;
    roleId?: string;
    permissionId?: string;
  } = {};

  const email = `payout-e2e-${randomUUID()}@example.invalid`;
  const sessionToken = randomBytes(32).toString("hex");

  try {
    const user = await prisma.user.create({
      data: {
        email,
        displayName: "Payout E2E Fixture",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
      select: { id: true },
    });
    created.userId = user.id;

    const community = await prisma.community.findFirst({
      where: { isEnabled: true },
      select: { id: true },
    });
    if (!community) {
      throw new Error("PAYOUT_E2E_REQUIRES_AN_ENABLED_COMMUNITY_FIXTURE");
    }

    const membership = await prisma.communityMember.create({
      data: {
        userId: user.id,
        communityId: community.id,
        role: "MEMBER",
        status: "ACTIVE",
      },
      select: { id: true },
    });
    created.communityMemberId = membership.id;

    if (options.withAdminAccess) {
      let role = await prisma.role.findUnique({ where: { key: "ADMIN" } });
      if (!role) {
        role = await prisma.role.create({
          data: {
            key: "ADMIN",
            name: "E2E Admin",
            isSystem: false,
          },
        });
        created.roleCreated = true;
      }
      created.roleId = role.id;

      let permission = await prisma.permission.findUnique({
        where: { key: "admin.access" },
      });
      if (!permission) {
        permission = await prisma.permission.create({
          data: { key: "admin.access", description: "E2E admin access" },
        });
        created.permissionCreated = true;
      }
      created.permissionId = permission.id;

      const existingRolePermission = await prisma.rolePermission.findUnique({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
      });
      if (!existingRolePermission) {
        await prisma.rolePermission.create({
          data: { roleId: role.id, permissionId: permission.id },
        });
        created.rolePermissionCreated = true;
      }

      const teamMember = await prisma.teamMember.create({
        data: { userId: user.id, isActive: true },
        select: { id: true },
      });
      created.teamMemberId = teamMember.id;

      await prisma.teamMemberRole.create({
        data: { teamMemberId: teamMember.id, roleId: role.id },
      });
      created.teamMemberRoleCreated = true;
    }

    const session = await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: createHash("sha256").update(sessionToken).digest("hex"),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
      select: { id: true },
    });
    created.sessionId = session.id;

    await context.addCookies([
      {
        name: "mtarena_session",
        value: sessionToken,
        url: BASE_URL,
        httpOnly: true,
        sameSite: "Lax",
        secure: BASE_URL.startsWith("https://"),
      },
    ]);

    const page = await context.newPage();

    const cleanup = async () => {
      if (created.sessionId) {
        await prisma.session.deleteMany({ where: { id: created.sessionId } });
      }
      if (created.teamMemberId) {
        if (created.teamMemberRoleCreated && created.roleId) {
          await prisma.teamMemberRole.deleteMany({
            where: {
              teamMemberId: created.teamMemberId,
              roleId: created.roleId,
            },
          });
        }
        await prisma.teamMember.deleteMany({
          where: { id: created.teamMemberId },
        });
      }
      if (created.communityMemberId) {
        await prisma.communityMember.deleteMany({
          where: { id: created.communityMemberId },
        });
      }
      if (created.userId) {
        await prisma.user.deleteMany({ where: { id: created.userId } });
      }
      if (created.rolePermissionCreated && created.roleId && created.permissionId) {
        await prisma.rolePermission.deleteMany({
          where: {
            roleId: created.roleId,
            permissionId: created.permissionId,
          },
        });
      }
      if (created.permissionCreated && created.permissionId) {
        await prisma.permission.deleteMany({
          where: { id: created.permissionId },
        });
      }
      if (created.roleCreated && created.roleId) {
        await prisma.role.deleteMany({ where: { id: created.roleId } });
      }
      await context.clearCookies();
      await context.close();
    };

    return { userId: user.id, sessionToken, context, page, cleanup };
  } catch (error) {
    if (created.sessionId) {
      await prisma.session.deleteMany({ where: { id: created.sessionId } });
    }
    if (created.teamMemberId) {
      if (created.teamMemberRoleCreated && created.roleId) {
        await prisma.teamMemberRole.deleteMany({
          where: { teamMemberId: created.teamMemberId, roleId: created.roleId },
        });
      }
      await prisma.teamMember.deleteMany({ where: { id: created.teamMemberId } });
    }
    if (created.communityMemberId) {
      await prisma.communityMember.deleteMany({
        where: { id: created.communityMemberId },
      });
    }
    if (created.userId) {
      await prisma.user.deleteMany({ where: { id: created.userId } });
    }
    if (created.rolePermissionCreated && created.roleId && created.permissionId) {
      await prisma.rolePermission.deleteMany({
        where: {
          roleId: created.roleId,
          permissionId: created.permissionId,
        },
      });
    }
    if (created.permissionCreated && created.permissionId) {
      await prisma.permission.deleteMany({ where: { id: created.permissionId } });
    }
    if (created.roleCreated && created.roleId) {
      await prisma.role.deleteMany({ where: { id: created.roleId } });
    }
    throw error;
  }
}

async function createExistingOwnerSession(
  context: BrowserContext,
  userId: string,
): Promise<OwnerFixture> {
  const sessionToken = randomBytes(32).toString("hex");
  let sessionId: string | undefined;

  const cleanup = async () => {
    if (sessionId) {
      await prisma.session.deleteMany({
        where: { id: sessionId },
      });
    }
    await context.clearCookies();
    await context.close();
  };

  try {
    const session = await prisma.session.create({
      data: {
        userId,
        tokenHash: createHash("sha256")
          .update(sessionToken)
          .digest("hex"),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
      select: { id: true },
    });
    sessionId = session.id;

    await context.addCookies([
      {
        name: "mtarena_session",
        value: sessionToken,
        url: BASE_URL,
        httpOnly: true,
        sameSite: "Lax",
        secure: BASE_URL.startsWith("https://"),
      },
    ]);

    const page = await context.newPage();

    const identity: IdentityFixture = {
      userId,
      sessionToken,
      context,
      page,
      cleanup,
    };

    return {
      ...identity,
      identity,
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

type OwnerFixture = IdentityFixture & {
  identity: IdentityFixture;
  auditId?: string;
};

async function createTemporaryOwner(context: BrowserContext): Promise<OwnerFixture> {
  const existingOwner = await prisma.platformOwner.findUnique({
    where: { singleton: true },
    select: { userId: true },
  });
  if (existingOwner) {
    return createExistingOwnerSession(
      context,
      existingOwner.userId,
    );
  }

  const identity = await createIdentity(context, { withAdminAccess: false });
  const auditId = randomUUID();
  let ownerCreated = false;
  let auditCreated = false;

  try {
    await prisma.platformOwner.create({
      data: { singleton: true, userId: identity.userId },
    });
    ownerCreated = true;

    await prisma.platformOwnerAudit.create({
      data: {
        id: auditId,
        action: "E2E_TEMPORARY_OWNER_ASSIGNED",
        newOwnerUserId: identity.userId,
        reason: "Isolated payout E2E fixture",
        sourceReference: "tests/e2e/admin-payouts.spec.ts",
      },
    });
    auditCreated = true;

    return {
      ...identity,
      identity,
      auditId,
      cleanup: async () => {
        if (auditCreated) {
          await prisma.platformOwnerAudit.deleteMany({ where: { id: auditId } });
        }
        if (ownerCreated) {
          await prisma.platformOwner.deleteMany({
            where: { singleton: true, userId: identity.userId },
          });
        }
        await identity.cleanup();
      },
    };
  } catch (error) {
    if (auditCreated) {
      await prisma.platformOwnerAudit.deleteMany({ where: { id: auditId } });
    }
    if (ownerCreated) {
      await prisma.platformOwner.deleteMany({
        where: { singleton: true, userId: identity.userId },
      });
    }
    await identity.cleanup();
    throw error;
  }
}

async function ensureOwnerAdminNavigationAccess(userId: string): Promise<Cleanup> {
  const existingTeamMember = await prisma.teamMember.findUnique({
    where: { userId },
    select: { id: true, isActive: true },
  });

  if (existingTeamMember && !existingTeamMember.isActive) {
    throw new Error(
      "PAYOUT_E2E_PLATFORM_OWNER_HAS_INACTIVE_TEAM_MEMBERSHIP",
    );
  }

  const existingOwnerRole = await prisma.role.findUnique({
    where: { key: "OWNER" },
    select: { id: true },
  });

  if (existingTeamMember && existingOwnerRole) {
    const existingOwnerRoleLink = await prisma.teamMemberRole.findUnique({
      where: {
        teamMemberId_roleId: {
          teamMemberId: existingTeamMember.id,
          roleId: existingOwnerRole.id,
        },
      },
      select: { teamMemberId: true },
    });

    if (existingOwnerRoleLink) {
      return async () => {};
    }
  }

  let teamMemberId = existingTeamMember?.id;
  let createdTeamMemberId: string | undefined;
  let ownerRoleId = existingOwnerRole?.id;
  let createdOwnerRoleId: string | undefined;
  let ownerRoleLinkCreated = false;

  const cleanup = async () => {
    if (ownerRoleLinkCreated && teamMemberId && ownerRoleId) {
      await prisma.teamMemberRole.deleteMany({
        where: {
          teamMemberId,
          roleId: ownerRoleId,
        },
      });
    }
    if (createdTeamMemberId) {
      await prisma.teamMember.deleteMany({
        where: { id: createdTeamMemberId },
      });
    }
    if (createdOwnerRoleId) {
      await prisma.role.deleteMany({
        where: { id: createdOwnerRoleId },
      });
    }
  };

  try {
    if (!teamMemberId) {
      const teamMember = await prisma.teamMember.create({
        data: { userId, isActive: true },
        select: { id: true },
      });
      teamMemberId = teamMember.id;
      createdTeamMemberId = teamMember.id;
    }

    if (!ownerRoleId) {
      const ownerRole = await prisma.role.create({
        data: {
          key: "OWNER",
          name: "Temporary payout E2E owner",
          isSystem: false,
        },
        select: { id: true },
      });
      ownerRoleId = ownerRole.id;
      createdOwnerRoleId = ownerRole.id;
    }

    const ownerRoleLink = await prisma.teamMemberRole.findUnique({
      where: {
        teamMemberId_roleId: {
          teamMemberId,
          roleId: ownerRoleId,
        },
      },
      select: { teamMemberId: true },
    });

    if (!ownerRoleLink) {
      await prisma.teamMemberRole.create({
        data: {
          teamMemberId,
          roleId: ownerRoleId,
        },
      });
      ownerRoleLinkCreated = true;
    }

    return cleanup;
  } catch (error) {
    await cleanup();
    throw error;
  }
}

async function expectNoPayoutCollections(response: {
  status(): number;
  json(): Promise<unknown>;
}) {
  const body = (await response.json()) as Record<string, unknown>;
  expect(body).not.toHaveProperty("batches");
  expect(body).not.toHaveProperty("items");
  expect(body).not.toHaveProperty("operations");
}

async function expectPaginationCollection(value: unknown) {
  expect(value).toEqual(
    expect.objectContaining({
      data: expect.any(Array),
      pagination: expect.objectContaining({
        page: expect.any(Number),
        limit: expect.any(Number),
        total: expect.any(Number),
        totalPages: expect.any(Number),
      }),
    }),
  );
}

test.describe("admin payout access", () => {
  test("unauthenticated visitors receive 404 for the page and 401 for the API", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const pageResponse = await page.goto("/admin/payouts");
      expect(pageResponse?.status()).toBe(404);

      const apiResponse = await page.request.get(PAYOUT_API);
      expect(apiResponse.status()).toBe(401);
      await expectNoPayoutCollections(apiResponse);
    } finally {
      await context.close();
    }
  });

  test("an admin who is not the platform owner cannot access payouts", async ({
    browser,
  }) => {
    const ownerContext = await browser.newContext();
    const adminContext = await browser.newContext();
    let owner: OwnerFixture | undefined;
    let admin: IdentityFixture | undefined;

    try {
      owner = await createTemporaryOwner(ownerContext);
      admin = await createIdentity(adminContext, { withAdminAccess: true });

      const adminHome = await admin.page.goto("/admin");
      expect(adminHome?.status()).toBe(200);
      await expect(admin.page.locator('a[href="/admin/payouts"]')).toHaveCount(0);

      const pageResponse = await admin.page.goto("/admin/payouts");
      expect(pageResponse?.status()).toBe(404);

      const apiResponse = await admin.page.request.get(PAYOUT_API);
      expect(apiResponse.status()).toBe(403);
      const body = (await apiResponse.json()) as Record<string, unknown>;
      expect(body.error).toBe("NOT_PLATFORM_OWNER");
      expect(body).not.toHaveProperty("batches");
      expect(body).not.toHaveProperty("items");
      expect(body).not.toHaveProperty("operations");
    } finally {
      if (admin) await admin.cleanup();
      if (owner) await owner.cleanup();
      else await ownerContext.close();
      if (!admin) await adminContext.close();
    }
  });

  test("the platform owner sees the payout page in Arabic and English and only GET is used", async ({
    browser,
  }) => {
    const ownerContext = await browser.newContext();
    let owner: OwnerFixture | undefined;
    let ownerAdminAccessCleanup: Cleanup | undefined;
    let originalLanguage: string | undefined;
    const nonGetRequests: string[] = [];

    try {
      owner = await createTemporaryOwner(ownerContext);
      ownerAdminAccessCleanup = await ensureOwnerAdminNavigationAccess(
        owner.userId,
      );

      const ownerRecord = await prisma.platformOwner.findUnique({
        where: { singleton: true },
        select: {
          user: {
            select: { preferredLanguage: true },
          },
        },
      });
      originalLanguage = ownerRecord?.user.preferredLanguage;

      if (
        typeof originalLanguage !== "string" ||
        originalLanguage.length === 0
      ) {
        throw new Error(
          "PAYOUT_E2E_COULD_NOT_READ_ORIGINAL_OWNER_LANGUAGE",
        );
      }

      await owner.page.route("**/api/admin/rewards/**", async (route: Route) => {
        const request = route.request();
        if (request.method() !== "GET") {
          nonGetRequests.push(request.method());
          await route.abort();
          return;
        }
        await route.continue();
      });

      for (const language of ["ar", "en"] as const) {
        const languageResponse = await owner.page.request.patch(
          "/api/account/language",
          { data: { language } },
        );
        expect(languageResponse.status()).toBe(200);
        const languageBody =
          (await languageResponse.json()) as Record<string, unknown>;
        expect(languageBody.status).toBe("LANGUAGE_SAVED");

        const adminResponse = await owner.page.goto("/admin");
        expect(adminResponse?.status()).toBe(200);
        await expect(
          owner.page.locator('a[href="/admin/payouts"]'),
        ).toBeVisible();

        const response = await owner.page.goto("/admin/payouts");
        expect(response?.status()).toBe(200);

        const html = await owner.page.locator("html").getAttribute("dir");
        expect(html).toBe(language === "ar" ? "rtl" : "ltr");

        const apiResponse = await owner.page.evaluate(async (url: string) => {
          const response = await fetch(url, { method: "GET" });
          return {
            status: response.status,
            body: (await response.json()) as Record<string, unknown>,
          };
        }, PAYOUT_API);
        expect(apiResponse.status).toBe(200);
        await expectPaginationCollection(apiResponse.body.batches);
        await expectPaginationCollection(apiResponse.body.items);
        await expectPaginationCollection(apiResponse.body.operations);
      }

      expect(nonGetRequests).toEqual([]);
    } finally {
      try {
        if (owner && originalLanguage !== undefined) {
          const restoreResponse = await owner.page.request.patch(
            "/api/account/language",
            { data: { language: originalLanguage } },
          );
          expect(restoreResponse.status()).toBe(200);
          const restoreBody =
            (await restoreResponse.json()) as Record<string, unknown>;
          expect(restoreBody.status).toBe("LANGUAGE_SAVED");

          const restoredOwner = await prisma.platformOwner.findUnique({
            where: { singleton: true },
            select: {
              user: {
                select: { preferredLanguage: true },
              },
            },
          });
          expect(restoredOwner?.user.preferredLanguage).toBe(
            originalLanguage,
          );
        }
      } finally {
        try {
          if (ownerAdminAccessCleanup) {
            await ownerAdminAccessCleanup();
          }
        } finally {
          if (owner) {
            await owner.cleanup();
          } else {
            await ownerContext.close();
          }
        }
      }
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
