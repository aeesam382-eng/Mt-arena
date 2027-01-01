import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "tournament-*.spec.ts",
  testIgnore: "**/tournament-entry-admin.integration.spec.ts",
  fullyParallel: false,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: { trace: "off", screenshot: "off" },
});
