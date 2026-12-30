import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
export default defineConfig({
  test: { include: ["tests/*.test.ts"], env: loadEnv("test", process.cwd(), "DATABASE_URL") },
});
