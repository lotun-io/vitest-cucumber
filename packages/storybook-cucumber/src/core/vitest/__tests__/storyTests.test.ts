import path from "node:path";
import type { Plugin } from "vite";
import { expect, test } from "vitest";
import { addonOptionsKey } from "../../addonOptions.ts";
import type { PresetOptions } from "../../project.ts";
import { storyTestsPlugins } from "../storyTests.ts";

/**
 * What story tests' plugins add to Vite's pre-bundled packages for the docs block, in a project
 * (`name`: its folder) whose addons list `addonsInclude` to pre-bundle (Storybook's
 * `optimizeViteDeps` preset).
 */
const docsBlockIncludeIn = async (name: string, addonsInclude: string[]) => {
  const options = {
    configDir: path.resolve("/projects", name, ".storybook"),
    presets: {
      apply: (key: string, initial: unknown) =>
        Promise.resolve(key === "optimizeViteDeps" ? addonsInclude : initial),
    },
    [addonOptionsKey]: { import: ["../features/**/*.ts"] },
  } as unknown as PresetOptions;
  const plugin = storyTestsPlugins(options).find(
    ({ name: each }: Plugin) => each === "@lotun/storybook-cucumber:docs-block",
  );
  const config = plugin?.config;
  if (typeof config !== "function") {
    throw new Error("no docs block plugin with a `config` function");
  }
  const made = (await Reflect.apply(config, undefined, [])) as {
    optimizeDeps: { include: string[] };
  };
  return made.optimizeDeps.include;
};

test("story tests pre-bundle Storybook's highlighter where addon-docs is, as the preview does: a `preview.ts` importing the docs block loads in them too", async () => {
  expect(
    await docsBlockIncludeIn("with-docs", [
      "@storybook/addon-docs",
      "@storybook/addon-docs/blocks",
    ]),
  ).toEqual(["storybook/internal/components"]);
  expect(
    await docsBlockIncludeIn("without-docs", ["some-addon/preview"]),
  ).toEqual([]);
});
