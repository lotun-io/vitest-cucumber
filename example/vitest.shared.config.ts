// One config for six projects, and one `cucumber()` for all of them but `storybook`:
// - `node` and `browser`: the `node` example's features, in both modes.
// - `node-jsdom` and `node-playwright`: those examples', each with its own Vitest options.
// - `node-cucumber-js`: that example's. `cucumberCompatibility()` runs in node mode only, so it's in this
//   project, not at the top, where every project would get it.
// - `storybook`: the `storybook` example's story tests. The addon in its `.storybook/main.ts` brings the
//   plugin, with the options given there: the project doesn't inherit this `cucumber()`.
import { cucumber, cucumberCompatibility } from "@lotun/vitest-cucumber/config";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cucumber({
      import: [
        "features/support/support.ts",
        // `node-cucumber-js`'s steps, for Cucumber's own `Given`: `support.ts` doesn't import them.
        "features/support/steps/*.ts",
      ],
    }),
  ],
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
        // Support code written for `@cucumber/cucumber` runs next to the plugin's own.
        plugins: [cucumberCompatibility("@cucumber/cucumber")],
        test: {
          name: "node-cucumber-js",
          root: "node-cucumber-js",
          include: ["features/**/*.feature"],
        },
      },
      {
        extends: true,
        test: {
          name: "node-jsdom",
          root: "node-jsdom",
          include: ["features/**/*.feature"],
          environment: "jsdom",
        },
      },
      {
        extends: true,
        test: {
          name: "node-playwright",
          root: "node-playwright",
          include: ["features/**/*.feature"],
          // The shop, served for the run (`app/`).
          globalSetup: ["app/serve.ts"],
          isolate: false,
          // More than the 5 seconds Playwright's `expect` waits: a failed check then shows its own
          // error, not the test's timeout.
          testTimeout: 15_000,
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
      {
        extends: false,
        plugins: [
          storybookTest({
            configDir: path.join(import.meta.dirname, "storybook/.storybook"),
          }),
        ],
        test: {
          name: "storybook",
          root: "storybook",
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
