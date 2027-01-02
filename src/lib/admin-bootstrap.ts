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

export async function ensureFirstAdminBootstrap(user: BootstrapUser | null): Promise<boolean> {
  const configuredEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  if (!configuredEmail || !user || user.status !== "ACTIVE") return false;
  const authenticatedEmail = user.email.trim().toLowerCase();
  if (!authenticatedEmail || authenticatedEmail !== configuredEmail) return false;
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${FIRST_ADMIN_BOOTSTRAP_LOCK})`;
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, status: true },
      });
      if (!currentUser || currentUser.status !== "ACTIVE" || currentUser.email.trim().toLowerCase() !== configuredEmail) return false;
      const permissions = [];
      for (const permission of BOOTSTRAP_PERMISSIONS) {
        permissions.push(
          await tx.permission.upsert({
            where: { key: permission.key },
            create: { key: permission.key, description: permission.description },
            update: {},
            select: { id: true, key: true },
          }),
        );
      }
      const existingAdmin = await tx.teamMember.findFirst({
        where: {
          isActive: true,
          overrides: { none: { permission: { key: "admin.access" }, effect: "DENY" } },
          OR: [
            { roles: { some: { role: { rolePermissions: { some: { permission: { key: "admin.access" } } } } } } },
            { overrides: { some: { permission: { key: "admin.access" }, effect: "GRANT" } } },
            { roles: { some: { role: { key: "OWNER" } } } },
          ],
        },
        select: { id: true },
      });
      if (existingAdmin) return false;
      const existingMember = await tx.teamMember.findUnique({
        where: { userId: currentUser.id },
        select: {
          id: true,
          overrides: {
            where: { permission: { key: "admin.access" }, effect: "DENY" },
            select: { permissionId: true },
          },
        },
      });
      if (existingMember?.overrides.length) return false;
      const adminRole = await tx.role.upsert({
        where: { key: "ADMIN" },
        create: { key: "ADMIN", name: "Admin", description: "System administrative role", isSystem: true },
        update: {},
        select: { id: true },
      });
      await tx.rolePermission.createMany({
        data: permissions.map((permission) => ({ roleId: adminRole.id, permissionId: permission.id })),
        skipDuplicates: true,
      });
      const teamMember = await tx.teamMember.upsert({
        where: { userId: currentUser.id },
        create: { userId: currentUser.id, isActive: true },
        update: { isActive: true },
        select: { id: true },
      });
      await tx.teamMemberRole.upsert({
        where: { teamMemberId_roleId: { teamMemberId: teamMember.id, roleId: adminRole.id } },
        create: { teamMemberId: teamMember.id, roleId: adminRole.id },
        update: {},
      });
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch {
    return false;
  }
}
