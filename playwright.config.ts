import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3310",
    launchOptions: { executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined },
  },
  webServer: {
    command: "node --env-file-if-exists=.env --import tsx scripts/browser-server.ts",
    url: "http://127.0.0.1:3310",
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
