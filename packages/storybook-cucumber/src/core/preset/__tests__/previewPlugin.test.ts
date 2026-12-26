import path from "node:path";
import { expect, test } from "vitest";
import { addonOptionsKey } from "../../addonOptions.ts";
import type { PresetOptions } from "../../project.ts";
import { previewPlugin } from "../previewPlugin.ts";

/**
 * What the preview's plugin has Vite pre-bundle, in a project (`name`: its folder) whose addons
 * list `addonsInclude` to pre-bundle (Storybook's `optimizeViteDeps` preset).
 */
const includedIn = async (name: string, addonsInclude: string[]) => {
  const asked: string[] = [];
  const options = {
    configDir: path.resolve("/projects", name, ".storybook"),
    presets: {
      apply: (key: string, initial: unknown) => {
        asked.push(key);
        return Promise.resolve(
          key === "optimizeViteDeps" ? addonsInclude : initial,
        );
      },
    },
    presetsList: [],
    [addonOptionsKey]: { import: ["../features/**/*.ts"] },
  } as unknown as PresetOptions;
  const { config } = previewPlugin(options);
  if (typeof config !== "function") {
    throw new Error("the plugin's `config` isn't a function");
  }
  const made = (await Reflect.apply(config, undefined, [])) as {
    optimizeDeps: { include: string[] };
  };
  return { include: made.optimizeDeps.include, asked };
};

const highlighter = "storybook/internal/components";

test("Storybook's highlighter is pre-bundled where addon-docs lists its blocks to pre-bundle, with the page's packages", async () => {
  const { include, asked } = await includedIn("with-docs", [
    "@storybook/addon-docs",
    "@storybook/addon-docs/blocks",
    "react",
  ]);
  expect(asked).toEqual(["optimizeViteDeps"]);
  expect(include).toContain(highlighter);
  expect(include.length).toBeGreaterThan(1);
});

test("without addon-docs it isn't: nothing there imports it, the page's packages alone", async () => {
  const withDocs = await includedIn("with-docs-again", [
    "@storybook/addon-docs/blocks",
  ]);
  const without = await includedIn("without-docs", ["some-addon/preview"]);
  expect(without.include).not.toContain(highlighter);
  expect(without.include).toEqual(
    withDocs.include.filter((name) => name !== highlighter),
  );
});
