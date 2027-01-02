import type { User } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type BootstrapUser = Pick<User, "id" | "email" | "status">;

const BOOTSTRAP_PERMISSIONS = [
  { key: "admin.access", description: "Access the admin area" },
  { key: "tournaments.entries.manage", description: "Manage tournament entries" },
  { key: "tournaments.bracket.manage", description: "Manage tournament brackets" },
  { key: "tournaments.rewards.manage", description: "Manage tournament rewards" },
] as const;

const FIRST_ADMIN_BOOTSTRAP_LOCK = 1297365314n;

function normalizeBootstrapEmail(value: string): string {
  let normalized = value.trim();

  if (normalized.length >= 2) {
    const first = normalized[0];
    const last = normalized[normalized.length - 1];

    if ((first === "'" || first === '"') && first === last) {
      normalized = normalized.slice(1, -1);
    }
  }

  let withoutInvisible = "";

  for (const character of normalized) {
    const code = character.codePointAt(0) ?? 0;

    const invisible =
      code === 0x00ad ||
      code === 0x034f ||
      code === 0x061c ||
      code === 0x115f ||
      code === 0x1160 ||
      code === 0x17b4 ||
      code === 0x17b5 ||
      code === 0x180e ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2060 && code <= 0x206f) ||
      code === 0x3164 ||
      (code >= 0xfe00 && code <= 0xfe0f) ||
      code === 0xfeff ||
      code === 0xffa0;

    if (!invisible) withoutInvisible += character;
  }

  normalized = withoutInvisible.trim().toLowerCase();

  const separator = normalized.lastIndexOf("@");
  if (separator <= 0) return normalized;

  let local = normalized.slice(0, separator);
  let domain = normalized.slice(separator + 1);

  if (domain === "gmail.com" || domain === "googlemail.com") {
    const plus = local.indexOf("+");
    if (plus >= 0) local = local.slice(0, plus);

    local = local.split(".").join("");
    domain = "gmail.com";
  }

  return local + "@" + domain;
}

function rejectBootstrap(reason: string): false {
  console.warn(`[ADMIN_BOOTSTRAP_REJECTED] ${reason}`);
  return false;
}

export async function ensureFirstAdminBootstrap(
  user: BootstrapUser | null,
): Promise<boolean> {
  const configuredEmails = [
    ...(process.env.ADMIN_BOOTSTRAP_EMAIL ?? "").split(","),
    ...(process.env.RESEND_TEST_MODE === "true"
      ? (process.env.RESEND_ALLOWED_RECIPIENT ?? "").split(",")
      : []),
  ]
    .map(normalizeBootstrapEmail)
    .filter(Boolean);

  if (!configuredEmails.length) {
    return rejectBootstrap("CONFIG_NOT_SET");
  }

  if (!user) {
    return rejectBootstrap("NO_AUTHENTICATED_USER");
  }

  if (user.status !== "ACTIVE") {
    return rejectBootstrap("AUTHENTICATED_USER_INACTIVE");
  }

  const authenticatedEmail = normalizeBootstrapEmail(user.email);

  if (!authenticatedEmail || !configuredEmails.includes(authenticatedEmail)) {
    return rejectBootstrap("EMAIL_MISMATCH");
  }

  try {
    const bootstrapped = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(${FIRST_ADMIN_BOOTSTRAP_LOCK})`;

      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, status: true },
      });

      if (!currentUser) {
        return { ok: false as const, reason: "USER_RECHECK_NOT_FOUND" };
      }

      if (currentUser.status !== "ACTIVE") {
        return { ok: false as const, reason: "USER_RECHECK_INACTIVE" };
      }

      if (
        !configuredEmails.includes(
          normalizeBootstrapEmail(currentUser.email),
        )
      ) {
        return {
          ok: false as const,
          reason: "USER_RECHECK_EMAIL_MISMATCH",
        };
      }

      const permissions = [];

      for (const permission of BOOTSTRAP_PERMISSIONS) {
        permissions.push(
          await tx.permission.upsert({
            where: { key: permission.key },
            create: {
              key: permission.key,
              description: permission.description,
            },
            update: {},
            select: { id: true, key: true },
          }),
        );
      }

      const existingAdmin = await tx.teamMember.findFirst({
        where: {
          isActive: true,
          overrides: {
            none: {
              permission: { key: "admin.access" },
              effect: "DENY",
            },
          },
          OR: [
            {
              roles: {
                some: {
                  role: {
                    rolePermissions: {
                      some: {
                        permission: { key: "admin.access" },
                      },
                    },
                  },
                },
              },
            },
            {
              overrides: {
                some: {
                  permission: { key: "admin.access" },
                  effect: "GRANT",
                },
              },
            },
            {
              roles: {
                some: {
                  role: { key: "OWNER" },
                },
              },
            },
          ],
        },
        select: { id: true },
      });

      if (existingAdmin) {
        return { ok: false as const, reason: "ADMIN_ALREADY_EXISTS" };
      }

      const existingMember = await tx.teamMember.findUnique({
        where: { userId: currentUser.id },
        select: {
          id: true,
          overrides: {
            where: {
              permission: { key: "admin.access" },
              effect: "DENY",
            },
            select: { permissionId: true },
          },
        },
      });

      if (existingMember?.overrides.length) {
        return {
          ok: false as const,
          reason: "USER_HAS_DENY_OVERRIDE",
        };
      }

      const adminRole = await tx.role.upsert({
        where: { key: "ADMIN" },
        create: {
          key: "ADMIN",
          name: "Admin",
          description: "System administrative role",
          isSystem: true,
        },
        update: {},
        select: { id: true },
      });

      await tx.rolePermission.createMany({
        data: permissions.map((permission) => ({
          roleId: adminRole.id,
          permissionId: permission.id,
        })),
        skipDuplicates: true,
      });

      const teamMember = await tx.teamMember.upsert({
        where: { userId: currentUser.id },
        create: {
          userId: currentUser.id,
          isActive: true,
        },
        update: { isActive: true },
        select: { id: true },
      });

      await tx.teamMemberRole.upsert({
        where: {
          teamMemberId_roleId: {
            teamMemberId: teamMember.id,
            roleId: adminRole.id,
          },
        },
        create: {
          teamMemberId: teamMember.id,
          roleId: adminRole.id,
        },
        update: {},
      });

      return { ok: true as const };
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    if (!bootstrapped.ok) {
      return rejectBootstrap(bootstrapped.reason);
    }

    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return rejectBootstrap(`PRISMA_${error.code}`);
    }

    if (error instanceof Prisma.PrismaClientValidationError) {
      return rejectBootstrap("PRISMA_VALIDATION_ERROR");
    }

    return rejectBootstrap("TRANSACTION_FAILED");
  }
}
