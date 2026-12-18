import { spawnSync } from "node:child_process";
import path from "node:path";

function fail(message: string): never {
  console.error(`Production E2E blocked: ${message}`);
  process.exit(1);
}

const target = process.env.PLAYWRIGHT_BASE_URL;
if (!target) {
  fail("Set PLAYWRIGHT_BASE_URL to the approved deployed QA environment.");
}

let targetUrl: URL;
try {
  targetUrl = new URL(target);
} catch {
  fail("PLAYWRIGHT_BASE_URL must be a valid HTTPS URL.");
}
if (targetUrl.protocol !== "https:") {
  fail("Tests require an HTTPS deployment URL.");
}
if (
  targetUrl.hostname === "localhost" ||
  targetUrl.hostname.endsWith(".localhost") ||
  targetUrl.hostname === "127.0.0.1" ||
  targetUrl.hostname === "[::1]"
) {
  fail("Tests must target a hosted QA deployment, not localhost.");
}
if (process.env.E2E_ALLOW_MUTATIONS !== "true") {
  fail("The E2E suite writes data; set E2E_ALLOW_MUTATIONS=true only after approving the target.");
}

const playwrightCli = path.join(
  process.cwd(),
  "node_modules",
  "@playwright",
  "test",
  "cli.js"
);
const result = spawnSync(process.execPath, [playwrightCli, "test"], {
  env: process.env,
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
