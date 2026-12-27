import { expect, test } from "@playwright/test";

const communities = ["reflex-mobile", "pubg-mobile", "free-fire", "call-of-duty-mobile", "fortnite", "roblox"];

test("public lobby renders six database-backed community cards", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator(".games-grid .game-card");
  await expect(cards).toHaveCount(6);
  for (const slug of communities) {
    const card = page.locator(`[data-community-slug="${slug}"]`);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("href", `/communities/${slug}`);
    await expect(card.locator("h3")).not.toHaveText("COMMUNITY UNAVAILABLE");
  }
});

test("lobby retains community cards when a community is closed", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".games-grid .game-card")).toHaveCount(6);
  const closed = page.locator('[data-community-status="closed"]');
  if (await closed.count()) {
    await expect(closed.first()).toBeVisible();
    await expect(closed.first()).toHaveAttribute("aria-disabled", "true");
  }
});

test("lobby portals expose only implemented destinations", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#portals")).toBeVisible();
  await expect(page.locator('#portals a[href="/arcade"]')).toHaveCount(1);
  await expect(page.locator('#portals a[href="/blog"], #portals a[href="/channels"], #portals a[href="/studio"]')).toHaveCount(0);
  await page.locator('#portals a[href="/arcade"]').click();
  await expect(page).toHaveURL("/arcade");
  await expect(page.getByRole("heading", { name: "PLAY THE ORIGINALS." })).toBeVisible();
});

test("lobby has no community economy or fabricated tournament listings", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("LUCKY SPIN", { exact: false })).toHaveCount(0);
  await expect(page.getByText("TOURNAMENT ARENA", { exact: false })).toHaveCount(0);
  await expect(page.getByText("WALLET", { exact: false })).toHaveCount(0);
});

test("lobby keeps interface text unselectable and language controls usable", async ({ page }) => {
  await page.goto("/");
  const card = page.locator(".games-grid .game-card").first();
  await expect(card).toBeVisible();
  const style = await card.evaluate((element) => getComputedStyle(element).userSelect);
  expect(style).toBe("none");
  const languageSelect = page.getByRole("combobox");
  await expect(languageSelect).toHaveCount(1);
  await languageSelect.selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await languageSelect.selectOption("hi");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await languageSelect.selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("lobby supports all five languages with the correct text direction", async ({ page }) => {
  await page.goto("/");

  const expectedLanguages = ["en", "ar", "hi", "pt", "de"];
  const observedLanguages = new Set<string>();
  const languageSelect = page.getByRole("combobox");
  await expect(languageSelect).toHaveCount(1);

  for (let index = 0; index < expectedLanguages.length; index += 1) {
    const html = page.locator("html");
    const language = await html.getAttribute("lang");
    const direction = await html.getAttribute("dir");

    expect(language).toBeTruthy();
    observedLanguages.add(language!);
    expect(direction).toBe(language === "ar" ? "rtl" : "ltr");

    if (index < expectedLanguages.length - 1) {
      await languageSelect.selectOption(expectedLanguages[index + 1]);
    }
  }

  expect([...observedLanguages].sort()).toEqual([...expectedLanguages].sort());
});

test("lobby remains within mobile and iPad viewport widths", async ({ page }) => {
  const viewports = [
    { width: 390, height: 844 },
    { width: 820, height: 1180 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto("/");

    await expect(page.locator(".games-grid .game-card")).toHaveCount(6);

    const dimensions = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    }));

    expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
  }
});
