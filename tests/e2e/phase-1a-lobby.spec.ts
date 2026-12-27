import { expect, test, type Locator } from "@playwright/test";

const communities = ["reflex-mobile", "pubg-mobile", "free-fire", "call-of-duty-mobile", "fortnite", "roblox"];

async function expectLanguageSelection(items: Locator, activeName: string) {
  const languageTexts = await items.allTextContents();
  const normalizedNames = languageTexts.map((text) =>
    text.replace(/✓/g, "").replace(/\s+/g, " ").trim(),
  );
  expect(normalizedNames).toEqual(["English", "Deutsch", "Português", "हिन्दी", "عربي"]);

  const checkmarkCounts = languageTexts.map((text) => (text.match(/✓/g) ?? []).length);
  expect(checkmarkCounts.reduce((total, count) => total + count, 0)).toBe(1);
  expect(checkmarkCounts).toEqual(
    ["English", "Deutsch", "Português", "हिन्दी", "عربي"].map((name) =>
      name === activeName ? 1 : 0,
    ),
  );
}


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

  const languageButton = page.locator(".mt-language-trigger");
  await expect(languageButton).toBeVisible();
  await expect(languageButton).toContainText("LANGUAGE");
  await expect(languageButton.locator("svg.mt-language-globe")).toHaveCount(1);
  await expect(languageButton).toHaveAttribute("aria-haspopup", "menu");
  await expect(languageButton).toHaveAttribute("aria-expanded", "false");
  await languageButton.click();

  const languageMenu = page.getByRole("menu");
  await expect(languageMenu).toBeVisible();
  const languageItems = languageMenu.getByRole("menuitemradio");
  await expect(languageItems).toHaveCount(5);
  await expectLanguageSelection(languageItems, "English");
  await expect(languageItems.nth(0)).toHaveAttribute("aria-checked", "true");

  await page.keyboard.press("Escape");
  await expect(languageMenu).toHaveCount(0);
  await expect(languageButton).toHaveAttribute("aria-expanded", "false");
  await expect(languageButton).toBeFocused();
});

test("lobby supports all five languages with the correct text direction", async ({ page }) => {
  await page.goto("/");

  const expectedLanguages = [
    { code: "en", name: "English", dir: "ltr", lead: "ENTER THE", intro: "One player identity. Six independent game worlds." },
    { code: "de", name: "Deutsch", dir: "ltr", lead: "BETRITT DIE", intro: "Eine Spieleridentität. Sechs unabhängige Spielwelten." },
    { code: "pt", name: "Português", dir: "ltr", lead: "ENTRE NA", intro: "Uma identidade de jogador. Seis mundos de jogos independentes." },
    { code: "hi", name: "हिन्दी", dir: "ltr", lead: "एरीना में", intro: "एक खिलाड़ी पहचान और छह स्वतंत्र गेमिंग दुनिया।" },
    { code: "ar", name: "عربي", dir: "rtl", lead: "ادخل إلى", intro: "هوية لاعب واحدة وستة عوالم ألعاب مستقلة." },
  ];
  const languageButton = page.locator(".mt-language-trigger");

  for (const expected of expectedLanguages) {
    await languageButton.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const items = menu.getByRole("menuitemradio");
    await expect(items).toHaveCount(5);
    await expectLanguageSelection(items, expected.name);
    await expect(menu.getByRole("menuitemradio", { name: expected.name })).toHaveAttribute("aria-checked", "true");

    await expect(page.locator("html")).toHaveAttribute("lang", expected.code);
    await expect(page.locator("html")).toHaveAttribute("dir", expected.dir);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(expected.lead);
    await expect(page.locator(".arena-copy > p")).toContainText(expected.intro);

    const nextLanguage = expectedLanguages[expectedLanguages.indexOf(expected) + 1];
    if (nextLanguage) {
      await menu.getByRole("menuitemradio", { name: nextLanguage.name }).click();
      await expect(menu).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("lang", nextLanguage.code);
      await expect(page.locator("html")).toHaveAttribute("dir", nextLanguage.dir);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(nextLanguage.lead);
      await expect(page.locator(".arena-copy > p")).toContainText(nextLanguage.intro);
      await expect(languageButton).toBeFocused();
    } else {
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(languageButton).toBeFocused();
    }
  }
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
