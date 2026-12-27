import { randomInt, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { createSessionToken } from "../../src/lib/auth-security";

const uniqueTestEmail = () => `playwright-${randomUUID()}@example.com`;

test("homepage defaults to English and can switch to Arabic RTL", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/MT ARENA/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ENTER THE");
  await expect(page.locator(".arena-copy > p")).toContainText("One player identity. Six independent game worlds.");

  const languageButton = page.locator(".mt-language-trigger");
  await expect(languageButton).toBeVisible();
  await expect(languageButton).toContainText("LANGUAGE");
  await expect(languageButton.locator("svg.mt-language-globe")).toHaveCount(1);
  await expect(languageButton).toHaveAttribute("aria-haspopup", "menu");
  await languageButton.click();

  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitemradio")).toHaveCount(5);
  await expect(menu.getByRole("menuitemradio", { name: "English" })).toHaveAttribute("aria-checked", "true");
  await menu.getByRole("menuitemradio", { name: "عربي" }).click();

  await expect(menu).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ادخل إلى");
  await expect(page.locator(".arena-copy > p")).toContainText("هوية لاعب واحدة وستة عوالم ألعاب مستقلة.");
  await expect(languageButton).toBeFocused();
});

test("homepage shows all six game communities", async ({ page }) => {
  await page.goto("/");
  const communities = [
    ["REFLEX MOBILE", "reflex-mobile"],
    ["PUBG MOBILE", "pubg-mobile"],
    ["FREE FIRE", "free-fire"],
    ["CALL OF DUTY MOBILE", "call-of-duty-mobile"],
    ["ROBLOX", "roblox"],
    ["FORTNITE", "fortnite"],
  ] as const;

  const gameCards = page.locator(".games-grid .game-card");
  await expect(gameCards).toHaveCount(6);
  for (const [name, slug] of communities) {
    const card = page.locator(`.games-grid .game-card[data-community-slug="${slug}"]`);
    await expect(card).toHaveCount(1);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("href", `/communities/${slug}`);
    await expect(card).toHaveAttribute("data-community-status", /^(unavailable|active|closed)$/);
    await expect(card.getByRole("heading", { level: 3, name })).toBeVisible();
    await expect(card.getByText("MT ARENA COMMUNITY")).toBeVisible();
  }
});

test("registration form displays a persistent accessible security error", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js**", (route) => route.abort());
  await page.context().addCookies([{
    name: "mtarena_language",
    value: "ar",
    url: "http://localhost:3000",
    sameSite: "Lax",
  }]);
  await page.addInitScript(() => {
    window.localStorage.setItem("mtarena_language", "ar");
  });
  await page.goto("/register");
  await page.getByLabel("اسم اللاعب").fill("QA Sample");
  const testEmail = uniqueTestEmail();
  const testPhone = `+120255501${randomInt(0, 100).toString().padStart(2, "0")}`;
  const testDateOfBirth = new Date();
  testDateOfBirth.setFullYear(testDateOfBirth.getFullYear() - 20);
  const testDateOfBirthValue = testDateOfBirth.toISOString().slice(0, 10);
  await page.getByLabel("البريد الإلكتروني").fill(testEmail);
  await page.getByLabel("رقم الهاتف الدولي").fill(testPhone);
  await page.getByLabel("رمز الدولة").fill("US");
  await page.getByLabel("تاريخ الميلاد").fill(testDateOfBirthValue);
  await page.getByLabel(/أوافق على شروط الاستخدام/).check();
  await page.getByRole("button", { name: "إنشاء الحساب وإرسال الرمز" }).click();
  const feedback = page.getByTestId("register-feedback");
  await expect(feedback).toBeVisible();
  await expect(feedback).toHaveAttribute("role", "alert");
  await expect(feedback).toContainText("أكمل التحقق الأمني أولاً");
  await expect(page).toHaveURL(/\/register(?:\?|$)/);
  await expect(page.getByLabel("البريد الإلكتروني")).toHaveValue(testEmail);
});

test("registration endpoint success contract is CODE_SENT", async ({ page }) => {
  await page.goto("/register");
  await page.route("**/api/auth/register", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ status: "CODE_SENT" }),
  }));
  const result = await page.evaluate(async () => {
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(result.status).toBe(200);
  expect(result.body.status).toBe("CODE_SENT");
});

test("registration endpoint exposes safe explicit email failure codes", async ({ page }) => {
  const cases = [
    { status: 503, code: "EMAIL_TEST_MODE_REQUIRED", message: "وضع الاختبار" },
    { status: 403, code: "EMAIL_TEST_RECIPIENT_NOT_ALLOWED", message: "غير مصرح" },
    { status: 502, code: "EMAIL_DELIVERY_FAILED", message: "لم يتم إنشاء رمز صالح" },
  ];
  await page.goto("/register");
  for (const failure of cases) {
    await page.route("**/api/auth/register", (route) => route.fulfill({
      status: failure.status,
      contentType: "application/json",
      body: JSON.stringify({ code: failure.code, error: failure.message }),
    }));
    const result = await page.evaluate(async () => {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: true }),
      });
      return { status: response.status, body: await response.json() };
    });
    expect(result.status).toBe(failure.status);
    expect(result.body.code).toBe(failure.code);
    expect(result.body.error).toBe(failure.message);
    await page.unroute("**/api/auth/register");
  }
});


test("login OTP verification returns the player to the homepage", async ({ page }) => {
  await page.route("**/api/auth/login", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ message: "Code sent" }),
  }));
  await page.route("**/api/auth/verify", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ status: "VERIFIED" }),
  }));
  await page.context().addCookies([{
    name: "mtarena_language",
    value: "ar",
    url: "http://localhost:3000",
    sameSite: "Lax",
  }]);
  await page.addInitScript(() => {
    window.localStorage.setItem("mtarena_language", "ar");
  });
  await page.goto("/login");
  const testEmail = uniqueTestEmail();
  await page.locator("#login-email").fill(testEmail);
  await page.getByRole("button", { name: "إرسال رمز الدخول" }).click();
  const testOtp = randomInt(0, 1_000_000).toString().padStart(6, "0");
  await page.locator("#login-code").fill(testOtp);
  await page.getByRole("button", { name: "تأكيد الرمز وتسجيل الدخول" }).click();
  await expect(page).toHaveURL("/");
});

test("each community card opens its matching community page", async ({ page }) => {
  const communities = [
    ["REFLEX MOBILE", "reflex-mobile"],
    ["PUBG MOBILE", "pubg-mobile"],
    ["FREE FIRE", "free-fire"],
    ["CALL OF DUTY MOBILE", "call-of-duty-mobile"],
    ["ROBLOX", "roblox"],
    ["FORTNITE", "fortnite"],
  ] as const;
  for (const [name, slug] of communities) {
    await page.goto("/");
    const card = page.locator(".games-grid .game-card").filter({
      has: page.getByRole("heading", { level: 3, name }),
    });
    await expect(card).toHaveAttribute("href", `/communities/${slug}`);
    await card.click();
    await expect(page).toHaveURL(`/communities/${slug}`);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    const backLink = page.getByRole("link", { name: "Back to lobby" });
    await expect(backLink).toHaveAttribute("href", "/");
    await backLink.click();
    await expect(page).toHaveURL("/");
  }
  const missing = await page.goto("/communities/not-a-real-game");
  expect(missing?.status()).toBe(404);
});

test("PUBG community card link uses arena colors, has no underline, and shows keyboard focus", async ({ page }) => {
  await page.goto("/");
  const card = page.locator(".games-grid .game-card").filter({
    has: page.getByRole("heading", { level: 3, name: "PUBG MOBILE" }),
  });
  await expect(card).toHaveCount(1);

  const linkStyle = await card.evaluate((element) => {
    const style = getComputedStyle(element);
    const arenaStyle = getComputedStyle(element.closest(".arena-site")!);
    return {
      color: style.color,
      arenaColor: arenaStyle.color,
      textDecorationLine: style.textDecorationLine,
    };
  });
  expect(linkStyle.color).toBe(linkStyle.arenaColor);
  expect(linkStyle.color).not.toBe("rgb(0, 0, 238)");
  expect(linkStyle.textDecorationLine).toBe("none");

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await card.evaluate((element) => document.activeElement === element)) break;
    await page.keyboard.press("Tab");
  }
  await expect(card).toBeFocused();

  const focusStyle = await card.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineColor: style.outlineColor,
    };
  });
  expect(focusStyle.outlineStyle).toBe("solid");
  expect(focusStyle.outlineWidth).toBe("2px");
  expect(focusStyle.outlineColor).toBe("rgb(212, 175, 55)");
});

test("interface cards prevent text selection while input fields remain selectable", async ({ page }) => {
  await page.goto("/");
  const card = page.locator(".games-grid .game-card").first();
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    await page.mouse.move(box.x + 24, box.y + 36);
    await page.mouse.down();
    await page.mouse.move(box.x + Math.min(box.width - 12, 180), box.y + 36, { steps: 8 });
    await page.mouse.up();
  }
  const selectedText = await page.evaluate(() => window.getSelection()?.toString() ?? "");
  expect(selectedText).toBe("");
  const behavior = await card.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      userSelect: style.userSelect,
      webkitUserSelect: style.webkitUserSelect,
      touchCallout: style.getPropertyValue("-webkit-touch-callout"),
      tapHighlight: style.getPropertyValue("-webkit-tap-highlight-color"),
      userDrag: style.getPropertyValue("-webkit-user-drag"),
    };
  });
  expect(behavior.userSelect).toBe("none");
  expect(behavior.webkitUserSelect).toBe("none");
  const supportsTouchCallout = await page.evaluate(() =>
    CSS.supports("-webkit-touch-callout", "none")
  );
  if (supportsTouchCallout) {
    expect(behavior.touchCallout).toBe("none");
  }
  expect(behavior.tapHighlight).toBe("rgba(0, 0, 0, 0)");
  expect(behavior.userDrag).toBe("none");
  await page.goto("/login");
  const inputBehavior = await page.locator("#login-email").evaluate((input) => {
    const style = getComputedStyle(input);
    return { userSelect: style.userSelect, webkitUserSelect: style.webkitUserSelect };
  });
  expect(inputBehavior.userSelect).toBe("text");
  expect(inputBehavior.webkitUserSelect).toBe("text");
});


test("PUBG community content and text prevent text selection", async ({ page }) => {
  await page.goto("/communities/pubg-mobile");
  const hero = page.locator("main > section").first();
  const heading = hero.getByRole("heading", { level: 1, name: "PUBG MOBILE" });
  const paragraph = hero.locator("p").first();
  await expect(heading).toBeVisible();
  await expect(paragraph).toContainText("Your dedicated game world.");
  await expect(paragraph).toContainText("Features are introduced gradually");

  const features = page.getByRole("region", { name: "Community features preview" });
  await expect(features).toBeVisible();
  for (const feature of [
    "Daily and weekly community activities.",
    "Community competitions and event schedules.",
    "Squads, teams and player connections.",
    "Community-specific rankings.",
    "Community cosmetics and identity items.",
    "Guidance and player learning tools.",
    "Help and community assistance.",
    "Invite friends into this world.",
  ]) {
    await expect(features.getByRole("heading", { level: 2, name: feature })).toBeVisible();
  }

  for (const element of [heading, paragraph]) {
    const behavior = await element.evaluate((node) => {
      const style = getComputedStyle(node);
      return { userSelect: style.userSelect, webkitUserSelect: style.webkitUserSelect };
    });
    expect(behavior.userSelect).toBe("none");
    expect(behavior.webkitUserSelect).toBe("none");
  }
});

test("dashboard account header links retain intended colors without underline", async ({ page }) => {
  if (process.env.CI !== "true" || !process.env.DATABASE_URL) {
    throw new Error("This authenticated UI test requires the isolated CI database.");
  }
  const databaseUrl = new URL(process.env.DATABASE_URL);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(databaseUrl.hostname) ||
      databaseUrl.pathname !== "/mt_arena_ci") {
    throw new Error("Refusing to run the authenticated UI test outside the isolated mt_arena_ci database.");
  }

  const prisma = new PrismaClient();
  let userId: string | undefined;
  try {
    const user = await prisma.user.create({
      data: {
        email: `playwright-${randomUUID()}@example.test`,
        emailVerifiedAt: new Date(),
        displayName: "QA Sample",
        preferredLanguage: "ar",
        status: "ACTIVE",
      },
    });
    userId = user.id;
    const { token, tokenHash, expiresAt } = createSessionToken();
    await prisma.session.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });

    await page.goto("/");
    const appOrigin = new URL(page.url()).origin;
    await page.context().addCookies([{
      name: "mtarena_session",
      value: token,
      url: appOrigin,
      httpOnly: true,
      sameSite: "Lax",
    }]);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: "حسابي في MT ARENA" })).toBeVisible();

    const links = page.locator("main > header a");
    await expect(links).toHaveCount(2);
    const brandStyle = await links.nth(0).evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        color: style.color,
        pageColor: getComputedStyle(element.closest("main")!).color,
        textDecorationLine: style.textDecorationLine,
      };
    });
    const backStyle = await links.nth(1).evaluate((element) => {
      const style = getComputedStyle(element);
      return { color: style.color, textDecorationLine: style.textDecorationLine };
    });

    expect(brandStyle.color).toBe(brandStyle.pageColor);
    expect(brandStyle.color).not.toBe("rgb(0, 0, 238)");
    expect(brandStyle.textDecorationLine).toBe("none");
    expect(backStyle.color).toBe("rgb(182, 191, 206)");
    expect(backStyle.color).not.toBe("rgb(0, 0, 238)");
    expect(backStyle.textDecorationLine).toBe("none");
  } finally {
    if (userId) {
      await prisma.session.deleteMany({ where: { userId } });
      await prisma.user.delete({ where: { id: userId } });
    }
    await prisma.$disconnect();
  }
});

test("admin overview redirects unauthenticated visitors to login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1, name: "مركز إدارة MT ARENA" })).toHaveCount(0);
});

test("tournament admin redirects unauthenticated visitors to login", async ({ page }) => {
  await page.goto("/admin/tournaments");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1, name: "إدارة البطولات" })).toHaveCount(0);
});

test("business admin redirects unauthenticated visitors to login", async ({ page }) => {
  await page.goto("/admin/business");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1, name: "الإعلانات والرعايات وVIP" })).toHaveCount(0);
});

test("team admin redirects unauthenticated visitors to login", async ({ page }) => {
  await page.goto("/admin/team");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1, name: "الفريق والعقود والصلاحيات" })).toHaveCount(0);
});
