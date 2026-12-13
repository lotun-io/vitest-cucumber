// The docs' examples as projects (`./snippets/<page>/<example>/`): each written by following its
// page, its code the page's (copied by hand), run in the modes the page says it works in, so a page
// whose code no longer works fails the suite. `pnpm test` in `docs/` runs them alone; the root's
// suite (`../vitest.config.ts`) runs `docsProjects`, with its coverage's plugin.
import { cucumber } from "@lotun/vitest-cucumber/config";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import {
  defineConfig,
  type TestProjectInlineConfiguration,
} from "vitest/config";

/** The modes a snippet's project runs in: node mode, browser mode, Storybook's story tests. */
type Mode = "node" | "browser" | "storybook";

/** Browser mode in Chromium: a project's own (Vitest writes its instances' names into it). */
const browser = () => ({
  enabled: true,
  headless: true,
  provider: playwright(),
  instances: [{ browser: "chromium" as const }],
  screenshotFailures: false,
});

/**
 * The project of `example` (its folder in `./snippets/`) in `mode`: its own `vitest.config.ts` where
 * it has one (a page quotes it), else node and browser mode's with the plugin, its support code
 * `features/**\/*.ts`; story tests' by the Vitest addon (the plugin from the addon,
 * `.storybook/main.ts`). `plugins`: the caller's own, as the root's coverage, for a project with
 * its own config file alone: one without extends the caller's config (Vitest's default for an
 * inline project), its plugins too.
 */
const snippetProject = (
  example: string,
  mode: Mode,
  plugins: Plugin[],
): TestProjectInlineConfiguration => {
  const root = path.join(import.meta.dirname, "snippets", example);
  const name = `docs: ${example} (${mode})`;
  const config = path.join(root, "vitest.config.ts");
  if (existsSync(config)) {
    return {
      extends: config,
      plugins,
      test: {
        name,
        root,
        ...(mode === "browser" && { browser: browser() }),
      },
    };
  }
  if (mode === "storybook") {
    return {
      plugins: [storybookTest({ configDir: path.join(root, ".storybook") })],
      test: { name, browser: browser() },
    };
  }
  return {
    plugins: [cucumber({ import: ["features/**/*.ts"] })],
    test: {
      name,
      root,
      include: ["features/**/*.feature"],
      ...(mode === "browser" && { browser: browser() }),
    },
  };
};

/** Each snippet's projects, by its folder in `./snippets/`: the modes its page names. */
const snippets: Record<string, readonly Mode[]> = {
  // Getting started, and the plugin's README.
  "getting-started/cart": ["node"],
  // Guides › Support code, "Vitest's test context".
  "guides/support-code/vitest-world": ["node", "browser"],
  // Guides › Support code, "In a Storybook project".
  "guides/support-code/storybook-world": ["storybook"],
};

/** The docs' projects: each example's, in each of its modes. */
export const docsProjects = (
  plugins: Plugin[] = [],
): TestProjectInlineConfiguration[] =>
  Object.entries(snippets).flatMap(([example, modes]) =>
    modes.map((mode) => snippetProject(example, mode, plugins)),
  );

export default defineConfig({
  test: {
    projects: docsProjects(),
  },
});
