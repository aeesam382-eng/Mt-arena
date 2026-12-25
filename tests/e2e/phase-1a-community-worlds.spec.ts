import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

const communities = ["pubg-mobile", "free-fire", "call-of-duty-mobile", "fortnite", "roblox"];

function assertIsolatedCiDatabase() {
  if (process.env.CI !== "true" || !process.env.DATABASE_URL) {
    throw new Error("Community state tests require the isolated CI database.");
  }
  const url = new URL(process.env.DATABASE_URL);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname) || url.pathname !== "/mt_arena_ci") {
    throw new Error("Refusing community state test writes outside the isolated mt_arena_ci database.");
  }
}

test("all five known community routes resolve to their own database-backed worlds", async ({ page }) => {
  for (const slug of communities) {
    await page.goto(`/communities/${slug}`);
    await expect(page.locator("main[data-community-id]")).toHaveAttribute("data-community-status", /active|closed/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to lobby" })).toHaveAttribute("href", "/");
  }
});

test("unknown community slug returns 404", async ({ page }) => {
  const response = await page.goto("/communities/not-a-real-community");
  expect(response?.status()).toBe(404);
});

test("disabled community remains a page and shows the closed state", async ({ page }) => {
  assertIsolatedCiDatabase();
  const prisma = new PrismaClient();
  const community = await prisma.community.findFirst({
    where: { slug: "pubg-mobile" },
    select: { id: true, isEnabled: true },
  });
  if (!community) throw new Error("CI seed must contain pubg-mobile community.");
  try {
    await prisma.community.update({ where: { id: community.id }, data: { isEnabled: false } });
    await page.goto("/communities/pubg-mobile");
    await expect(page.locator("main[data-community-status='closed']")).toBeVisible();
    await expect(page.getByText("This community is temporarily closed. Its page remains available while access is paused.")).toBeVisible();
  } finally {
    await prisma.community.update({ where: { id: community.id }, data: { isEnabled: community.isEnabled } });
    await prisma.$disconnect();
  }
});

test("disabled game closes its community world without changing the route", async ({ page }) => {
  assertIsolatedCiDatabase();
  const prisma = new PrismaClient();
  const community = await prisma.community.findFirst({
    where: { slug: "pubg-mobile" },
    select: { game: { select: { id: true, isEnabled: true } } },
  });
  if (!community) throw new Error("CI seed must contain pubg-mobile community.");
  try {
    await prisma.game.update({ where: { id: community.game.id }, data: { isEnabled: false } });
    await page.goto("/communities/pubg-mobile");
    await expect(page.locator("main[data-community-status='closed']")).toBeVisible();
  } finally {
    await prisma.game.update({ where: { id: community.game.id }, data: { isEnabled: community.game.isEnabled } });
    await prisma.$disconnect();
  }
});
