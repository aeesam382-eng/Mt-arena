import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { createSessionToken, hashSessionToken } from "@/lib/auth-security";

export const SESSION_COOKIE = "mtarena_session";

export async function startSession(userId: string) {
  const { token, tokenHash, expiresAt } = createSessionToken();
  await prisma.session.create({ data: { userId, tokenHash, expiresAt } });
  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: hashSessionToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  cookies().set(SESSION_COOKIE, "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", expires: new Date(0),
  });
}

export async function getCurrentUser() {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findFirst({
    where: {
      tokenHash: hashSessionToken(token),
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { status: "ACTIVE", emailVerifiedAt: { not: null } },
    },
    select: {
      user: {
        select: { id: true, email: true, displayName: true, phone: true, countryCode: true, status: true, hidePresence: true, preferredLanguage: true },
      },
    },
  });
  return session?.user ?? null;
}


/** Touch only the authenticated session; never creates or extends a session. */
export async function touchCurrentSession() {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return false;
  const now = new Date();
  const result = await prisma.session.updateMany({
    where: { tokenHash: hashSessionToken(token), revokedAt: null, expiresAt: { gt: now }, user: { status: "ACTIVE", emailVerifiedAt: { not: null } } },
    data: { lastSeenAt: now },
  });
  return result.count === 1;
}
