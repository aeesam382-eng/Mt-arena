import { expect, test } from "@playwright/test";

test("homepage defaults to English and can switch to Arabic RTL", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/MT ARENA/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.locator("button.language-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("button.language-toggle")).toBeVisible();
});

test("homepage shows all five enabled game communities", async ({ page }) => {
  await page.goto("/");
  const gameCards = page.locator(".games-grid .game-card");
  await expect(gameCards).toHaveCount(5);
  for (const name of ["PUBG MOBILE", "FREE FIRE", "CALL OF DUTY MOBILE", "ROBLOX", "FORTNITE"]) {
    const card = gameCards.filter({ has: page.getByRole("heading", { level: 3, name }) });
    await expect(card).toHaveCount(1);
    await expect(card.getByText("ACTIVE COMMUNITY · JOIN NOW")).toBeVisible();
    await expect(card.getByText("COMING SOON TO MT ARENA")).toHaveCount(0);
  }
});

test("admin overview is labelled as a preview", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "مركز إدارة MT ARENA" })).toBeVisible();
  await expect(page.getByText("DEMO · OWNER VIEW")).toBeVisible();
  await expect(page.getByText("خصوصية الإدارة المالية")).toBeVisible();
});

test("tournament admin preview loads", async ({ page }) => {
  await page.goto("/admin/tournaments");
  await expect(page.getByRole("heading", { level: 1, name: "إدارة البطولات" })).toBeVisible();
  await expect(page.getByText("نماذج توضيحية وليست سجلات فعلية")).toBeVisible();
});

test("business admin preview loads", async ({ page }) => {
  await page.goto("/admin/business");
  await expect(page.getByRole("heading", { level: 1, name: "الإعلانات والرعايات وVIP" })).toBeVisible();
  await expect(page.getByText("OWNER CHANNELS ≠ PAID PROMOTION")).toBeVisible();
});

test("team and contracts preview loads", async ({ page }) => {
  await page.goto("/admin/team");
  await expect(page.getByRole("heading", { level: 1, name: "الفريق والعقود والصلاحيات" })).toBeVisible();
  await expect(page.getByText("FINANCIAL PRIVACY")).toBeVisible();
});
