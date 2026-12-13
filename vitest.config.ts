import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Load .env into process.env without overriding variables that are already set.
// Test workers inherit process.env, so TEST_DATABASE_URL reaches the tests.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "contracts",
          root: "packages/contracts",
          environment: "node",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "api",
          root: "apps/api",
          environment: "node",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        // Reuses the web app's Vite config so the "@/" alias and the React
        // plugin behave the same in tests as in the bundle.
        extends: "./apps/web/vite.config.ts",
        test: {
          name: "web",
          root: "apps/web",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["./src/test/setup.ts"],
        },
      },
    ],
  },
});
