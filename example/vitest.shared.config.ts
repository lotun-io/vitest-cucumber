// One config and one `cucumber()`, shared by two projects: the same features in node and browser
// mode. They're the `node` example's, in its folder.
import { cucumber } from "@lotun/vitest-cucumber/config";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cucumber({ import: ["features/support/**/*.ts"] })],
  test: {
    name: "shared",
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          root: "node",
          include: ["features/**/*.feature"],
        },
      },
      {
        extends: true,
        test: {
          name: "browser",
          root: "node",
          include: ["features/**/*.feature"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
