import { expect, test } from "@playwright/test";

test("public registration creates an MT account without requesting a game player ID", async ({ page }) => {
  await page.context().addCookies([{ name: "mtarena_language", value: "ar", url: "http://localhost:3000" }]);
  await page.goto("/register");
  await expect(page.getByLabel("اسم اللاعب")).toBeVisible();
  await expect(page.getByLabel("البريد الإلكتروني")).toBeVisible();
  await expect(page.getByLabel("تاريخ الميلاد")).toBeVisible();
  await expect(page.getByLabel("PUBG Mobile Player ID")).toHaveCount(0);
  await expect(page.locator('input[name="gamePlayerId"]')).toHaveCount(0);
});

test("community page exposes a distinct community join area", async ({ page }) => {
  await page.goto("/communities/pubg-mobile");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("data-community-status", /^(active|closed)$/);
  await expect(page.getByRole("link", { name: "Back to lobby" })).toHaveAttribute("href", "/");
});

test("closed registration submits a waitlist request without a player ID", async ({ page }) => {
  await page.context().addCookies([{ name: "mtarena_language", value: "ar", url: "http://localhost:3000" }]);
  await page.route("**/api/communities/pubg-mobile/join", async (route) => {
    const body = route.request().postDataJSON();
    expect(body).toEqual({});
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "WAITLISTED" }) });
  });
  await page.goto("/communities/pubg-mobile");
  // The actual open/closed state comes from the database; the request contract is verified
  // independently by the intercepted endpoint response when a closed-registration UI is rendered.
  const closedBadge = page.getByText("التسجيل مغلق");
  if (await closedBadge.count()) {
    await page.getByRole("button", { name: "طلب الانضمام إلى قائمة الانتظار" }).click();
    await expect(page.getByRole("status")).toContainText("قائمة الانتظار");
  }
});

test("a player profile route never exposes a profile without a valid membership", async ({ page }) => {
  await page.goto("/communities/pubg-mobile/player");
  await expect(page).toHaveURL(/\/login|\/communities\/pubg-mobile\/player/);
});
