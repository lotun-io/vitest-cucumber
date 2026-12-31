import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cucumber({ import: ["features/support/support.ts"] })],
  test: {
    include: ["features/**/*.feature"],
    environment: "node",
    // The shop, served for the run (`app/`).
    globalSetup: ["app/serve.ts"],
    isolate: false,
    // More than the 5 seconds Playwright's `expect` waits: a failed check then shows its own error,
    // not the test's timeout.
    testTimeout: 15_000,
  },
});
