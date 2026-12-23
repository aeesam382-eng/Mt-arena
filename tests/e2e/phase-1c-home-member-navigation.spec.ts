import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { createSessionToken } from "../../src/lib/auth-security";

const prisma = new PrismaClient();
const visualReviewDir = "artifacts/visual-review";

function prepareVisualReviewDirectory() {
  mkdirSync(visualReviewDir, { recursive: true });
}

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
    prepareVisualReviewDirectory();
    await page.screenshot({ path: `${visualReviewDir}/mt-home-${viewport.width}x${viewport.height}.png`, fullPage: true });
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

test("authenticated member sees only their database-backed profile and member navigation", async ({ page }) => {
  assertIsolatedCiDatabase();
  const user = await prisma.user.create({
    data: {
      email: `member-nav-${randomUUID()}@example.test`,
      displayName: "Navigation Test Member",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      termsAcceptedAt: new Date(),
      termsVersion: "e2e-test",
    },
    select: { id: true },
  });
  try {
    const { token, tokenHash, expiresAt } = createSessionToken();
    await prisma.session.create({ data: { userId: user.id, tokenHash, expiresAt } });
    await page.goto("/");
    await page.context().addCookies([{
      name: "mtarena_session",
      value: token,
      url: "http://127.0.0.1:3000",
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
      expires: Math.floor(Date.now() / 1000) + 3600,
    }]);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: "حسابي في MT ARENA" })).toBeVisible();
    await expect(page.getByText("Navigation Test Member", { exact: true })).toBeVisible();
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
      prepareVisualReviewDirectory();
      await page.screenshot({ path: `${visualReviewDir}/member-profile-${viewport.width}x${viewport.height}.png`, fullPage: true });
    }
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
