import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3003";
const target = new URL(baseURL);
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
if (
  !localHosts.has(target.hostname) &&
  process.env.E2E_ALLOW_MUTATIONS !== "true"
) {
  throw new Error(
    "E2E against a hosted target writes data; set E2E_ALLOW_MUTATIONS=true only after approving it."
  );
}

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile-chromium",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
});
