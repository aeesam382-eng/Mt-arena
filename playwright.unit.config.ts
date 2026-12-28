import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "tournament-logic.spec.ts",
  fullyParallel: true,
  reporter: "list",
  use: { trace: "off", screenshot: "off" },
});
