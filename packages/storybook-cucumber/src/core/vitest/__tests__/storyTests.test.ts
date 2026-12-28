import path from "node:path";
import type { Plugin } from "vite";
import { describe, expect, test } from "vitest";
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

describe("the Vitest addon leaves feature files alone", () => {
  /** Has story tests' plugins resolved in a config with `addon`, the Vitest addon's plugin. */
  const resolveWith = (addon: object) => {
    const plugin = storyTestsPlugins({
      configDir: path.resolve("/projects/shop/.storybook"),
      [addonOptionsKey]: { import: [] },
    } as unknown as PresetOptions).find(
      ({ name }: Plugin) => name === "@lotun/storybook-cucumber:story-tests",
    );
    Reflect.apply(plugin?.configResolved as () => void, undefined, [
      { plugins: [{ name: "other" }, addon] },
    ]);
  };

  test("its transform is as it was, for every other file; the same plugin in two configs too", () => {
    const transform = () => undefined;
    const addon: Plugin = { name: "vite-plugin-storybook-test", transform };
    resolveWith(addon);
    resolveWith(addon);
    const { handler, filter } = addon.transform as {
      handler: unknown;
      filter: { id: { exclude: RegExp } };
    };
    expect(handler).toBe(transform);
    const left = ["/p/cart.feature", "/p/cart.feature.md"];
    const taken = ["/p/Cart.stories.ts", "/p/cart.feature.ts"];
    expect(
      [...left, ...taken].filter((file) => filter.id.exclude.test(file)),
    ).toEqual(left);
  });

  test("another plugin than expected: an error, never tests that run no step", () => {
    for (const addon of [
      { name: "vite-plugin-storybook-test-2", transform: () => undefined },
      { name: "vite-plugin-storybook-test" },
    ]) {
      expect(() => resolveWith(addon)).toThrow(
        "your Storybook may be newer than the addon supports",
      );
    }
  });
});
