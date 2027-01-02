import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { ensureFirstAdminBootstrap } from "@/lib/admin-bootstrap";
import { prisma } from "@/lib/prisma";

type PermissionRecord = {
  effect: "GRANT" | "DENY";
};

export async function hasAdminPermission(userId: string, permissionKey = "admin.access"): Promise<boolean> {
  const member = await prisma.teamMember.findUnique({
    where: { userId },
    select: {
      isActive: true,
      roles: {
        select: {
          role: {
            select: {
              key: true,
              rolePermissions: {
                where: { permission: { key: permissionKey } },
                select: { permission: { select: { key: true } } },
              },
            },
          },
        },
      },
      overrides: {
        where: { permission: { key: permissionKey } },
        select: { effect: true },
      },
    },
  });

  if (!member?.isActive) return false;

  // Explicit OWNER membership is the only unconditional administrative bypass.
  if (member.roles.some(({ role }) => role.key === "OWNER")) return true;

  // A DENY override always wins over a role grant.
  const overrides = member.overrides as PermissionRecord[];
  if (overrides.some((override) => override.effect === "DENY")) return false;
  if (overrides.some((override) => override.effect === "GRANT")) return true;

  return member.roles.some(({ role }) =>
    role.rolePermissions.some(({ permission }) => permission.key === permissionKey),
  );
}

/** Protect every page under the (admin) route group. Pages intentionally mask forbidden routes as 404. */
export async function requireAdminPageAccess(permissionKey = "admin.access") {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fadmin");
  await ensureFirstAdminBootstrap(user);
  if (!await hasAdminPermission(user.id, permissionKey)) notFound();
  return user;
}

/** Use at the start of every administrative Route Handler, before reading or mutating protected data. */
export async function adminApiAuthorization(permissionKey = "admin.access"): Promise<NextResponse | null> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (!await hasAdminPermission(user.id, permissionKey)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  return null;
}

/** Use inside each future Server Action; never rely only on the protected page layout. */
export async function requireAdminActionPermission(permissionKey: string) {
  const user = await getCurrentUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  if (!await hasAdminPermission(user.id, permissionKey)) throw new Error("FORBIDDEN");
  return user;
}
