import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:43185";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.pw.ts",
  use: { baseURL, viewport: { width: 1440, height: 1000 } },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 43185 --strictPort",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
