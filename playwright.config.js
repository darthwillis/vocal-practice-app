import { defineConfig } from "@playwright/test";
const baseURL = process.env.PRACTICE_URL || "http://127.0.0.1:4173/";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  use: { baseURL, channel: "chromium" },
  webServer: process.env.PRACTICE_URL ? undefined : {
    command: "npm start", url: baseURL, reuseExistingServer: !process.env.CI
  }
});
