// The docs' examples as projects (`./snippets/<page>/<example>/`): each written by following its
// page, its code the page's (copied by hand), run in the modes the page says it works in, so a page
// whose code no longer works fails here. Run while working on the docs (`pnpm test` in `docs/`),
// not by the root's suite.
import { cucumber } from "@lotun/vitest-cucumber/config";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  defineConfig,
  type TestProjectInlineConfiguration,
} from "vitest/config";

/**
 * The modes a snippet's project runs in: node mode, browser mode, Storybook's story tests, and
 * `cucumber-js`: the example's `cucumber.test.ts`, a plain test that runs cucumber-js itself (code
 * a page shows written for `@cucumber/cucumber`).
 */
type Mode = "node" | "browser" | "storybook" | "cucumber-js";

/** Browser mode in Chromium: a project's own (Vitest writes its instances' names into it). */
const browser = () => ({
  enabled: true,
  headless: true,
  provider: playwright(),
  instances: [{ browser: "chromium" as const }],
  screenshotFailures: false,
});

/**
 * The packages of its own a snippet's page imports, by the snippet's folder in `./snippets/`: each
 * one's entry in that folder, as if installed (`tsconfig.json`'s `paths` say the same).
 */
const installed: Record<string, Record<string, string>> = {
  "guides/support-code/extensions/package": {
    "cart-steps": "cart-steps/index.ts",
  },
};

/**
 * The project of `example` (its folder in `./snippets/`) in `mode`: its own `vitest.config.ts` where
 * it has one (a page quotes it), else node and browser mode's with the plugin, its support code
 * `features/**\/*.ts`; story tests' by the Vitest addon (the plugin from the addon,
 * `.storybook/main.ts`); `cucumber-js`'s its `cucumber.test.ts` alone, no plugin.
 */
const snippetProject = (
  example: string,
  mode: Mode,
): TestProjectInlineConfiguration => {
  const root = path.join(import.meta.dirname, "snippets", example);
  const name = `docs: ${example} (${mode})`;
  const config = path.join(root, "vitest.config.ts");
  if (existsSync(config)) {
    return {
      extends: config,
      test: {
        name,
        root,
        ...(mode === "browser" && { browser: browser() }),
      },
    };
  }
  if (mode === "cucumber-js") {
    return { test: { name, root, include: ["cucumber.test.ts"] } };
  }
  if (mode === "storybook") {
    return {
      plugins: [storybookTest({ configDir: path.join(root, ".storybook") })],
      test: { name, browser: browser() },
    };
  }
  return {
    plugins: [cucumber({ import: ["features/**/*.ts"] })],
    resolve: {
      alias: Object.fromEntries(
        Object.entries(installed[example] ?? {}).map(([name, entry]) => [
          name,
          path.join(root, entry),
        ]),
      ),
    },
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
  // Guides › Support code › World and context, "Vitest's test context".
  "guides/support-code/world-and-context/vitest-world": ["node", "browser"],
  // Guides › Support code › Steps, "A step's data".
  "guides/support-code/steps/cart": ["node", "browser"],
  // Guides › Support code › Steps, "Parameter types": `.parameterType()`, typed through `Register`.
  "guides/support-code/steps/money": ["node", "browser"],
  // Guides › Support code › Steps, "Timeouts": a tag's `timeout`, the tagged scenario's limit.
  "guides/support-code/steps/slow": ["node", "browser"],
  // Guides › Support code › Extensions, "createExtension()": an extension in a file of its own,
  // its World's type imported from the support's file.
  "guides/support-code/extensions/shop": ["node", "browser"],
  // Guides › Support code › Extensions, "Shared parameter types": an extension of the types two
  // groups extend, no `Register`.
  "guides/support-code/extensions/groups": ["node", "browser"],
  // Guides › Support code › Extensions, "Extension package": a package's extension, the project's
  // World with what it needs.
  "guides/support-code/extensions/package": ["node", "browser"],
  // Guides › Support code › Cucumber compatibility: steps written for Cucumber next to the
  // plugin's, one World (its own `vitest.config.ts`, the page's).
  "guides/support-code/cucumber-compatibility/shop": ["node"],
  // Guides › Support code › Annotations, "Your World's annotate".
  "guides/support-code/annotations/vitest-annotations": ["node", "browser"],
  // Guides › Storybook › Stories and steps, "Storybook's story context": the World holding the
  // story, a step reading its `canvas`, the story's spy called.
  "guides/storybook/stories-and-steps/story-context": ["storybook"],
  // Guides › Storybook › Stories and steps, "The abort signal".
  "guides/storybook/stories-and-steps/abort-signal": ["storybook"],
  // Introduction, "Support code" and "Feature files": the plugin's side of each pair, and
  // Cucumber's, run by cucumber-js on the same feature file.
  "introduction/plugin": ["node", "browser"],
  "introduction/cucumber": ["cucumber-js"],
};

export default defineConfig({
  test: {
    // Each example's projects, in each of its modes.
    projects: Object.entries(snippets).flatMap(([example, modes]) =>
      modes.map((mode) => snippetProject(example, mode)),
    ),
  },
});
