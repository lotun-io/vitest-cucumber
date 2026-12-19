// The root features as Storybook's story tests (`./.storybook/`): the root suite's `storybook`
// project (`../../vitest.config.ts` extends this file), next to `node` and `browser` (the
// scenarios' Storybook projects, in `tmp/e2e/`, link this package's `node_modules`); `pnpm test` in
// `storybook/` runs it alone. The addon's presets give the project the rest: React's plugin
// (`@storybook/react-vite`'s), the plugin's plugins; its root is this folder (`storybookTest`: the
// one above `.storybook`), Vite's `server.fs.allow` the workspace root by default (the plugin's
// sources and the root features in it).
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import { defineConfig } from "vitest/config";
import {
  failFeaturesSkipped,
  nodeSourceCoverage,
  packagesPattern,
  sourcePattern,
} from "../../vitest.utils.ts";

export default defineConfig({
  plugins: [
    storybookTest({
      configDir: path.join(import.meta.dirname, ".storybook"),
    }),
    // The repo's coverage of the plugin's modules, as its suite measures them.
    nodeSourceCoverage([sourcePattern, packagesPattern]),
  ],
  test: {
    name: "storybook",
    // The empty stories every feature is linked to (`.storybook/main.ts`): one of Storybook's
    // stories, never a test file (its story isn't a test; the feature modules import it).
    // `features/fail/` fails on purpose (the failures to look at): left out unless the command
    // names it (`pnpm test features/fail/`). A feature file's BeforeAll runs for every file, even
    // one whose stories its tags skip: its hooks would fail the run.
    exclude: [
      "Empty.stories.ts",
      ...(failFeaturesSkipped ? ["../../features/fail/**"] : []),
    ],
    // Storybook's addon disables file writing for its project unless set (Vitest allows it on
    // localhost): without it, Vitest drops every annotation's attachment (`this.attach`'s data,
    // its content type), keeping its message. Allowed, as node and browser mode have them.
    api: { allowWrite: true },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
      screenshotFailures: false,
    },
  },
});
