import { randomUUID } from "node:crypto";
import { PrismaClient, UserStatus } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { makeOtp } from "../../src/lib/auth-security";

const databaseUrl = process.env.DATABASE_URL;
const hasIsolatedCiDatabase = (() => {
  if (process.env.CI !== "true" || !databaseUrl) return false;
  try {
    const parsedDatabaseUrl = new URL(databaseUrl);
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsedDatabaseUrl.hostname) &&
      parsedDatabaseUrl.pathname === "/mt_arena_ci";
  } catch {
    return false;
  }
})();

test.skip(!hasIsolatedCiDatabase, "Requires the isolated local mt_arena_ci database.");
const prisma = hasIsolatedCiDatabase ? new PrismaClient() : null;

test.afterAll(async () => {
  await prisma?.$disconnect();
});

async function createUserWithRegistrationOtp(status: UserStatus) {
  if (!prisma) throw new Error("The isolated CI database is unavailable.");
  const email = `auth-status-${randomUUID()}@example.test`;
  const user = await prisma.user.create({
    data: {
      email,
      displayName: "Auth Status Test",
      status,
      emailVerifiedAt: status === "ACTIVE" ? new Date() : null,
    },
  });
  const otp = makeOtp(email, "REGISTER");
  await prisma.emailOtp.create({
    data: {
      userId: user.id,
      email,
      codeHash: otp.codeHash,
      purpose: "REGISTER",
      expiresAt: otp.expiresAt,
    },
  });
  return { user, email, code: otp.code };
}

test.describe("registration account status guards", () => {
  test.skip(!hasIsolatedCiDatabase, "Requires the isolated local mt_arena_ci database.");
  test("a valid registration OTP activates only a pending account", async ({ request }) => {
    if (!prisma) throw new Error("The isolated CI database is unavailable.");
    const { user, email, code } = await createUserWithRegistrationOtp("PENDING");
    try {
      const response = await request.post("/api/auth/verify", {
        data: { email, code, purpose: "REGISTER" },
      });
      expect(response.status()).toBe(200);
      expect((await response.json()).status).toBe("VERIFIED");
      const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(updated.status).toBe("ACTIVE");
      expect(updated.emailVerifiedAt).not.toBeNull();
    } finally {
      await prisma.emailOtp.deleteMany({ where: { userId: user.id } });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
  
  for (const status of ["SUSPENDED", "DELETED"] as const) {
    test(`a valid registration OTP cannot activate a ${status.toLowerCase()} account`, async ({ request }) => {
      if (!prisma) throw new Error("The isolated CI database is unavailable.");
      const { user, email, code } = await createUserWithRegistrationOtp(status);
      try {
        const response = await request.post("/api/auth/verify", {
          data: { email, code, purpose: "REGISTER" },
        });
        expect(response.status()).toBe(400);
        const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        expect(unchanged.status).toBe(status);
        expect(unchanged.emailVerifiedAt).toBeNull();
      } finally {
        await prisma.emailOtp.deleteMany({ where: { userId: user.id } });
        await prisma.session.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { id: user.id } });
      }
    });
  }
  
  test("concurrent verification requests can activate a pending account only once", async ({ request }) => {
    if (!prisma) throw new Error("The isolated CI database is unavailable.");
    const { user, email, code } = await createUserWithRegistrationOtp("PENDING");
    try {
      const responses = await Promise.all([
        request.post("/api/auth/verify", { data: { email, code, purpose: "REGISTER" } }),
        request.post("/api/auth/verify", { data: { email, code, purpose: "REGISTER" } }),
      ]);
      const statuses = responses.map((response) => response.status()).sort((a, b) => a - b);
      expect(statuses).toEqual([200, 400]);
      const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(updated.status).toBe("ACTIVE");
      expect(updated.emailVerifiedAt).not.toBeNull();
      const sessions = await prisma.session.count({ where: { userId: user.id } });
      expect(sessions).toBe(1);
    } finally {
      await prisma.emailOtp.deleteMany({ where: { userId: user.id } });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
