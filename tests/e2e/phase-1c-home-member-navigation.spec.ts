import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { makeOtp } from "../../src/lib/auth-security";

const prisma = new PrismaClient();

function assertIsolatedCiDatabase() {
  const value = process.env.DATABASE_URL;
  if (process.env.CI !== "true" || !value) {
    throw new Error("Member navigation tests require the isolated CI database.");
  }
  const url = new URL(value);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname) || url.pathname !== "/mt_arena_ci") {
    throw new Error("Refusing member navigation test writes outside the isolated mt_arena_ci database.");
  }
}

test("home and member navigation remain usable at phone and iPad viewport widths", async ({ page }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 1366 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(page.locator("#worlds")).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document, `horizontal page overflow at ${viewport.width}px`).toBeLessThanOrEqual(dimensions.viewport);
  }
});

test("anonymous visitors cannot open the member profile", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "حسابي في MT ARENA" })).toHaveCount(0);
});

test("a synthetic member must complete the real OTP verification route before seeing their profile", async ({ page }) => {
  assertIsolatedCiDatabase();
  const email = `mt-arena-e2e-${randomUUID()}@example.test`;
  const user = await prisma.user.create({
    data: {
      email,
      displayName: "CI Synthetic Member",
      status: "PENDING",
      termsAcceptedAt: new Date(),
      termsVersion: "e2e-test",
    },
    select: { id: true },
  });

  try {
    // Generate a fresh OTP for this test run; never store a literal OTP in source.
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

    await page.goto("/");
    const verification = await page.evaluate(async ({ testEmail, code }) => {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: testEmail, code, purpose: "REGISTER" }),
      });
      return { status: response.status, body: await response.json() as { status?: string } };
    }, { testEmail: email, code: otp.code });

    expect(verification.status).toBe(200);
    expect(verification.body.status).toBe("VERIFIED");

    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: "حسابي في MT ARENA" })).toBeVisible();
    await expect(page.getByText("CI Synthetic Member", { exact: true })).toBeVisible();
    const navigation = page.getByRole("navigation", { name: "تنقل حساب العضو" });
    await expect(navigation.getByRole("link", { name: "الرئيسية" })).toHaveAttribute("href", "/");
    await expect(navigation.getByRole("link", { name: "ملفي الشخصي" })).toHaveAttribute("aria-current", "page");
    await expect(navigation.getByRole("link", { name: "عوالم الألعاب" })).toHaveAttribute("href", "/#worlds");
    await expect(navigation.getByRole("link", { name: "أقسام المنصة" })).toHaveAttribute("href", "/#portals");

    for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 1366 }]) {
      await page.setViewportSize(viewport);
      await page.reload();
      await expect(page.getByRole("navigation", { name: "تنقل حساب العضو" })).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }));
      expect(dimensions.document, `dashboard horizontal overflow at ${viewport.width}px`).toBeLessThanOrEqual(dimensions.viewport);
    }
  } finally {
    await prisma.emailOtp.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
