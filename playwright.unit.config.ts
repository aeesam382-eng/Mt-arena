import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "tournament-*.spec.ts",
  fullyParallel: false,
  reporter: "list",
  use: { trace: "off", screenshot: "off" },
});
