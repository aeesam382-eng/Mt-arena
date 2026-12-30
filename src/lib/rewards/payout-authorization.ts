import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export type PlatformOwnerAuthorizationErrorCode =
  | "UNAUTHENTICATED"
  | "PLATFORM_OWNER_NOT_CONFIGURED"
  | "NOT_PLATFORM_OWNER"
  | "PLATFORM_OWNER_AUTH_CHECK_FAILED";

export class PlatformOwnerAuthorizationError extends Error {
  readonly code: PlatformOwnerAuthorizationErrorCode;

  constructor(code: PlatformOwnerAuthorizationErrorCode) {
    super(code);
    this.name = "PlatformOwnerAuthorizationError";
    this.code = code;
  }
}

/**
 * Requires the authenticated user to be the single configured platform owner.
 *
 * Fails closed when authentication or owner configuration cannot be verified.
 * Performs read-only database access and never creates or modifies owner records.
 */
export async function requireCurrentPlatformOwner(): Promise<{
  userId: string;
}> {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;

  try {
    user = await getCurrentUser();
  } catch {
    throw new PlatformOwnerAuthorizationError(
      "PLATFORM_OWNER_AUTH_CHECK_FAILED",
    );
  }

  if (!user) {
    throw new PlatformOwnerAuthorizationError("UNAUTHENTICATED");
  }

  let owner: { userId: string } | null;

  try {
    owner = await prisma.platformOwner.findUnique({
      where: { singleton: true },
      select: { userId: true },
    });
  } catch {
    throw new PlatformOwnerAuthorizationError(
      "PLATFORM_OWNER_AUTH_CHECK_FAILED",
    );
  }

  if (!owner || typeof owner.userId !== "string" || !owner.userId.trim()) {
    throw new PlatformOwnerAuthorizationError(
      "PLATFORM_OWNER_NOT_CONFIGURED",
    );
  }

  if (owner.userId !== user.id) {
    throw new PlatformOwnerAuthorizationError("NOT_PLATFORM_OWNER");
  }

  return { userId: owner.userId };
}
