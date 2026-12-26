import { createHash, randomInt, randomUUID, randomBytes } from "node:crypto";
import { PrismaClient, type CommunityMemberStatus } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

const prisma = new PrismaClient();
const communitySlug = "pubg-mobile";
const maxAvatarBytes = 1024 * 1024;
const createdUserIds: string[] = [];

type PlayerFixture = {
  userId: string;
  communityId: string;
  profileId: string;
  token: string;
  playerId: string;
};

function assertIsolatedCiDatabase() {
  const value = process.env.DATABASE_URL;
  if (process.env.CI !== "true" || !value) {
    throw new Error("Player profile E2E tests require CI=true and DATABASE_URL.");
  }

  const url = new URL(value);
  if (
    !["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/mt_arena_ci"
  ) {
    throw new Error("Refusing player profile test writes outside the isolated mt_arena_ci database.");
  }
}

async function createPlayerFixture(status: CommunityMemberStatus = "ACTIVE"): Promise<PlayerFixture> {
  assertIsolatedCiDatabase();

  const community = await prisma.community.findFirst({
    where: { slug: communitySlug, isEnabled: true, game: { isEnabled: true } },
    select: { id: true },
  });
  if (!community) throw new Error("CI migrations must seed an enabled pubg-mobile community.");

  const now = new Date();
  const user = await prisma.user.create({
    data: {
      email: "e2e-player-" + randomUUID() + "@example.test",
      displayName: "Arena E2E Player",
      preferredLanguage: "ar",
      status: "ACTIVE",
      emailVerifiedAt: now,
      termsAcceptedAt: now,
      termsVersion: "e2e-test",
    },
    select: { id: true },
  });
  createdUserIds.push(user.id);

  const playerId = String(randomInt(1_000_000_000, 9_999_999_999));
  await prisma.communityMember.create({
    data: { userId: user.id, communityId: community.id, role: "MEMBER", status },
  });
  const profile = await prisma.playerGameProfile.create({
    data: {
      userId: user.id,
      communityId: community.id,
      gameSlug: communitySlug,
      playerId,
      inGameName: "ArenaInitial",
      isVerified: false,
    },
    select: { id: true },
  });

  // Use the production session contract: only the SHA-256 token hash is stored.
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  return { userId: user.id, communityId: community.id, profileId: profile.id, token, playerId };
}

async function authenticate(page: Page, token: string) {
  await page.context().addCookies([{
    name: "mtarena_session",
    value: token,
    url: "http://127.0.0.1:3000",
    httpOnly: true,
    secure: false,
    sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 3600,
  }]);
}

function makeSmallJpeg(): Buffer {
  // Minimal SOI + baseline SOF (16x16) + EOI payload for the route's signature parser.
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x10,
    0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x00, 0x03, 0x11, 0x00, 0xff, 0xd9,
  ]);
}

test.beforeAll(async () => {
  assertIsolatedCiDatabase();
  const community = await prisma.community.findFirst({
    where: { slug: communitySlug, isEnabled: true, game: { isEnabled: true } },
    select: { id: true },
  });
  if (!community) throw new Error("CI seed is missing the enabled PUBG Mobile community.");
});

test.afterEach(async () => {
  assertIsolatedCiDatabase();
  if (createdUserIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: [...createdUserIds] } } });
    createdUserIds.length = 0;
  }
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

// 1. Anonymous visitor must actually be redirected to login.
test("anonymous visitor is redirected to login instead of receiving a player profile", async ({ page }) => {
  const response = await page.goto("/communities/pubg-mobile/player");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

// 2. A real ACTIVE user, membership, profile and hashed session can open the profile.
test("active member sees database-backed player identity and the exact profile editor", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  await authenticate(page, fixture.token);

  await page.goto("/communities/pubg-mobile/player");
  await expect(page.getByRole("heading", { level: 1, name: "Arena E2E Player" })).toHaveText("Arena E2E Player");
  await expect(page.getByText("معرّف اللاعب", { exact: true }).locator("xpath=..").locator("strong"))
    .toHaveText(fixture.playerId);
  await expect(page.getByText("اسم اللاعب داخل اللعبة", { exact: true }).locator("xpath=..").locator("strong"))
    .toHaveText("ArenaInitial");
  await expect(page.locator("#player-editor-title")).toBeVisible();
  await expect(page.locator("#player-in-game-name")).toHaveValue("ArenaInitial");
  await expect(page.locator("#player-avatar")).toBeVisible();
});

// 3. PATCH updates the exact inGameName field and the editor reports success.
test("active member updates inGameName through the documented PATCH contract", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  await authenticate(page, fixture.token);
  const routeCommunity = await prisma.community.findFirst({ where: { slug: communitySlug, isEnabled: true, game: { isEnabled: true } }, select: { id: true, slug: true } });
  const session = await prisma.session.findUnique({ where: { tokenHash: createHash("sha256").update(fixture.token).digest("hex") }, select: { userId: true } });
  const sessionMembership = session && routeCommunity ? await prisma.communityMember.findUnique({ where: { userId_communityId: { userId: session.userId, communityId: routeCommunity.id } }, select: { status: true } }) : null;
  await page.goto("/communities/pubg-mobile/player");

  await page.locator("#player-in-game-name").fill("ArenaChampion");
  const patchResponsePromise = page.waitForResponse((response) =>
    response.request().method() === "PATCH" &&
      response.url() === new URL("/api/communities/pubg-mobile/player", page.url()).toString(),
  );
  await page.getByRole("button", { name: "حفظ الاسم" }).click();
  const patchResponse = await patchResponsePromise;
  const requestHeaders = await patchResponse.request().allHeaders();
  const apiProbe = patchResponse.status() === 403 ? await page.request.patch("/api/communities/pubg-mobile/player", { data: { inGameName: "ArenaChampion" } }) : null;
  const originProbeStatuses: Array<{ origin: string; status: number }> = [];
  if (patchResponse.status() === 403) { for (const origin of ["http://localhost:3000", "http://0.0.0.0:3000", "https://127.0.0.1:3000", "http://127.0.0.1:3001"]) {
    const probe = await page.request.patch("/api/communities/pubg-mobile/player", { data: { inGameName: "ArenaChampion" }, headers: { origin } }); originProbeStatuses.push({ origin, status: probe.status() }); if (probe.status() === 200) break; } }
  expect(patchResponse.status(), JSON.stringify({
    request: {
      origin: requestHeaders.origin,
      host: requestHeaders.host,
      referer: requestHeaders.referer,
      "content-type": requestHeaders["content-type"],
      "content-length": requestHeaders["content-length"],
    },
    response: patchResponse.headers(),
    diagnostic: { fixtureUserId: fixture.userId, sessionUserId: session?.userId ?? null, fixtureCommunityId: fixture.communityId, routeCommunityId: routeCommunity?.id ?? null, routeCommunitySlug: routeCommunity?.slug ?? null, sessionMembershipStatus: sessionMembership?.status ?? null, requestCookieMatchesFixture: (requestHeaders.cookie ?? "").includes("mtarena_session=" + fixture.token) },
    sameFixtureApiProbeStatus: apiProbe?.status() ?? null, originProbeStatuses,
  })).toBe(200);
  await expect(page.getByRole("status")).toContainText("تم حفظ اسم اللاعب داخل اللعبة.");

  const stored = await prisma.playerGameProfile.findUnique({
    where: { id: fixture.profileId },
    select: { inGameName: true },
  });
  expect(stored?.inGameName).toBe("ArenaChampion");
});

// 4. Updated name remains rendered after a full navigation/reload.
test("updated inGameName persists in PostgreSQL and remains visible after reload", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  await authenticate(page, fixture.token);
  await page.goto("/communities/pubg-mobile/player");

  const response = await page.request.patch("/api/communities/pubg-mobile/player", {
    data: { inGameName: "PersistedChampion" },
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "UPDATED", inGameName: "PersistedChampion" });

  await page.reload();
  await expect(page.locator("#player-in-game-name")).toHaveValue("PersistedChampion");
  await expect(page.getByText("اسم اللاعب داخل اللعبة", { exact: true }).locator("xpath=..").locator("strong"))
    .toHaveText("PersistedChampion");
});

// 5. Membership status is enforced by the page and profile PATCH endpoint.
test("PENDING, SUSPENDED and LEFT members cannot access or update a player profile", async ({ page }) => {
  const fixture = await createPlayerFixture("PENDING");
  await authenticate(page, fixture.token);

  for (const status of ["PENDING", "SUSPENDED", "LEFT"] as const) {
    await prisma.communityMember.update({
      where: { userId_communityId: { userId: fixture.userId, communityId: fixture.communityId } },
      data: { status },
    });

    const pageResponse = await page.goto("/communities/pubg-mobile/player");
    expect(pageResponse?.status(), "profile page for " + status).toBe(404);

    const patchResponse = await page.request.patch("/api/communities/pubg-mobile/player", {
      data: { inGameName: "MustNotBeSaved" },
    });
    expect(patchResponse.status(), "profile PATCH for " + status).toBe(403);
  }

  const stored = await prisma.playerGameProfile.findUnique({
    where: { id: fixture.profileId },
    select: { inGameName: true },
  });
  expect(stored?.inGameName).toBe("ArenaInitial");
});

// 6. A valid source image opens the cropper; only the approved 512x512 JPEG is posted.
test("valid large source image is cropped to 512x512 before avatar POST", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  await authenticate(page, fixture.token);

  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    (window as Window & { __avatarUploadInspection?: unknown }).__avatarUploadInspection = null;
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/communities/pubg-mobile/player/avatar") && init?.body instanceof FormData) {
        const file = init.body.get("avatar");
        if (file instanceof File) {
          const bitmap = await createImageBitmap(file);
          (window as Window & { __avatarUploadInspection?: unknown }).__avatarUploadInspection = {
            name: file.name,
            type: file.type,
            size: file.size,
            width: bitmap.width,
            height: bitmap.height,
          };
          bitmap.close();
        }
      }
      return originalFetch(input, init);
    };
  });

  await page.route("**/api/communities/pubg-mobile/player/avatar", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });

  await page.goto("/communities/pubg-mobile/player");
  const dataUrl = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 900;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context is required for this test.");
    context.fillStyle = "#d6a52c";
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  });

  await page.locator("#player-avatar").setInputFiles({
    name: "source-1200x900.png",
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1], "base64"),
  });

  await expect(page.getByRole("region", { name: "تعديل الصورة الشخصية" })).toBeVisible();
  await expect(page.getByRole("button", { name: "اعتماد الصورة" })).toBeEnabled();

  // Selecting a source image must not upload it before crop approval.
  expect(await page.evaluate(() =>
    (window as Window & { __avatarUploadInspection?: unknown }).__avatarUploadInspection
  )).toBeNull();

  await page.getByRole("button", { name: "اعتماد الصورة" }).click();
  await expect(page.getByRole("status")).toContainText("تم تحديث الصورة الشخصية.");

  const inspection = await page.evaluate(() =>
    (window as Window & { __avatarUploadInspection?: {
      name: string; type: string; size: number; width: number; height: number;
    } }).__avatarUploadInspection
  );
  expect(inspection).toBeTruthy();
  expect(inspection?.name).toBe("player-avatar.jpg");
  expect(inspection?.type).toBe("image/jpeg");
  expect(inspection?.width).toBe(512);
  expect(inspection?.height).toBe(512);
  expect(inspection?.size).toBeGreaterThan(0);
  expect(inspection?.size).toBeLessThanOrEqual(maxAvatarBytes);
});

// 7. A forged image MIME type fails image decoding and must never be posted.
test("fake image bytes fail in the cropper without an avatar POST", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  await authenticate(page, fixture.token);
  let uploadRequests = 0;
  await page.route("**/api/communities/pubg-mobile/player/avatar", async (route) => {
    uploadRequests++;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });

  await page.goto("/communities/pubg-mobile/player");
  await page.locator("#player-avatar").setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("this is not a PNG image"),
  });

  await expect(page.getByRole("region", { name: "تعديل الصورة الشخصية" })).toBeVisible();
  await expect(page.locator('p[role="alert"]')).toHaveText("تعذر قراءة أبعاد الصورة.");
  expect(uploadRequests).toBe(0);
});

// 8. A valid original larger than 1 MiB and smaller than 10 MiB is accepted for cropping.
test("editor accepts an original image over 1 MiB and uploads only the compressed crop", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  await authenticate(page, fixture.token);

  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    (window as Window & { __avatarUploadInspection?: unknown }).__avatarUploadInspection = null;
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/communities/pubg-mobile/player/avatar") && init?.body instanceof FormData) {
        const file = init.body.get("avatar");
        if (file instanceof File) {
          const bitmap = await createImageBitmap(file);
          (window as Window & { __avatarUploadInspection?: unknown }).__avatarUploadInspection = {
            name: file.name,
            type: file.type,
            size: file.size,
            width: bitmap.width,
            height: bitmap.height,
          };
          bitmap.close();
        }
      }
      return originalFetch(input, init);
    };
  });

  let uploadRequests = 0;
  await page.route("**/api/communities/pubg-mobile/player/avatar", async (route) => {
    uploadRequests++;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });

  await page.goto("/communities/pubg-mobile/player");

  // Generate a valid, detailed PNG whose source size is safely between 1 and 10 MiB.
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 800;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context is required for this test.");

    const imageData = context.createImageData(canvas.width, canvas.height);
    let seed = 123456789;

    for (let index = 0; index < imageData.data.length; index += 4) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;

      imageData.data[index] = seed & 0xff;
      imageData.data[index + 1] = (seed >>> 8) & 0xff;
      imageData.data[index + 2] = (seed >>> 16) & 0xff;
      imageData.data[index + 3] = 255;
    }

    context.putImageData(imageData, 0, 0);
    return canvas.toDataURL("image/png");
  });

  const sourceBuffer = Buffer.from(dataUrl.split(",")[1], "base64");
  expect(sourceBuffer.byteLength).toBeGreaterThan(maxAvatarBytes);
  expect(sourceBuffer.byteLength).toBeLessThan(10 * 1024 * 1024);

  await page.locator("#player-avatar").setInputFiles({
    name: "source-over-1mb.png",
    mimeType: "image/png",
    buffer: sourceBuffer,
  });

  await expect(page.getByRole("region", { name: "تعديل الصورة الشخصية" })).toBeVisible();
  await expect(page.getByRole("button", { name: "اعتماد الصورة" })).toBeEnabled();
  expect(uploadRequests).toBe(0);

  await page.getByRole("button", { name: "اعتماد الصورة" }).click();
  await expect(page.getByRole("status")).toContainText("تم تحديث الصورة الشخصية.");

  const inspection = await page.evaluate(() =>
    (window as Window & { __avatarUploadInspection?: {
      name: string; type: string; size: number; width: number; height: number;
    } }).__avatarUploadInspection
  );

  expect(uploadRequests).toBe(1);
  expect(inspection).toBeTruthy();
  expect(inspection?.name).toBe("player-avatar.jpg");
  expect(inspection?.type).toBe("image/jpeg");
  expect(inspection?.width).toBe(512);
  expect(inspection?.height).toBe(512);
  expect(inspection?.size).toBeGreaterThan(0);
  expect(inspection?.size).toBeLessThanOrEqual(maxAvatarBytes);
});

// 9. The API independently rejects a real WebP header declaring dimensions over 512x512.
test("avatar API rejects invalid dimensions even when the multipart type and RIFF signature look valid", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  await authenticate(page, fixture.token);

  const invalidDimensions = Buffer.alloc(30);
  invalidDimensions.write("RIFF", 0, "ascii");
  invalidDimensions.writeUInt32LE(22, 4);
  invalidDimensions.write("WEBP", 8, "ascii");
  invalidDimensions.write("VP8X", 12, "ascii");
  invalidDimensions.writeUIntLE(512, 24, 3); // VP8X stores dimension minus one: 513px.
  invalidDimensions.writeUIntLE(511, 27, 3); // 512px.

  const response = await page.request.post("/api/communities/pubg-mobile/player/avatar", {
    multipart: {
      avatar: { name: "513-by-512.webp", mimeType: "image/webp", buffer: invalidDimensions },
    },
  });
  expect(response.status()).toBe(400);
});

// 10. Avatar endpoints enforce authentication and active membership; private responses are not cacheable.
test("avatar POST and GET deny unauthorized access and return no-store on protected GET responses", async ({ page }) => {
  const endpoint = "/api/communities/pubg-mobile/player/avatar";
  const guestGet = await page.request.get(endpoint);
  expect(guestGet.status()).toBe(401);
  expect(guestGet.headers()["cache-control"]).toContain("no-store");

  const guestPost = await page.request.post(endpoint, {
    multipart: { avatar: { name: "avatar.jpg", mimeType: "image/jpeg", buffer: makeSmallJpeg() } },
  });
  expect(guestPost.status()).toBe(401);

  const fixture = await createPlayerFixture("SUSPENDED");
  await authenticate(page, fixture.token);
  const inactiveGet = await page.request.get(endpoint);
  expect(inactiveGet.status()).toBe(404);
  expect(inactiveGet.headers()["cache-control"]).toContain("no-store");
});

// 11. If private Blob replacement fails, the previously stored avatar URL remains unchanged.
test("failed private Blob replacement preserves the existing avatarUrl in PostgreSQL", async ({ page }) => {
  const fixture = await createPlayerFixture("ACTIVE");
  const previousUrl = "https://existing-private-image.private.blob.vercel-storage.com/player-avatars/previous.webp";
  await prisma.playerGameProfile.update({
    where: { id: fixture.profileId },
    data: { avatarUrl: previousUrl },
  });
  await authenticate(page, fixture.token);

  const response = await page.request.post("/api/communities/pubg-mobile/player/avatar", {
    multipart: {
      avatar: { name: "replacement.jpg", mimeType: "image/jpeg", buffer: makeSmallJpeg() },
    },
  });

  // CI deliberately has no production Blob credentials; the storage helper must fail closed.
  expect(response.status()).toBe(503);
  const stored = await prisma.playerGameProfile.findUnique({
    where: { id: fixture.profileId },
    select: { avatarUrl: true },
  });
  expect(stored?.avatarUrl).toBe(previousUrl);
});
