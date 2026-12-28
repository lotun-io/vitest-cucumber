import path from "node:path";
import { expect, test } from "vitest";
import { previewSupportId } from "../../../utils/names.ts";
import { addonOptionsKey } from "../../addonOptions.ts";
import type { PresetOptions } from "../../project.ts";
import { previewPlugin } from "../previewPlugin.ts";

/** Storybook's options for the project in `folder`, its presets answering by `apply`. */
const optionsOf = (
  folder: string,
  apply: (key: string, initial: unknown) => unknown,
) =>
  ({
    configDir: path.resolve(folder, ".storybook"),
    presets: {
      apply: (key: string, initial: unknown) =>
        Promise.resolve(apply(key, initial)),
    },
    presetsList: [],
    [addonOptionsKey]: { import: ["../features/**/*.ts"] },
  }) as unknown as PresetOptions;

/**
 * What the preview's plugin has Vite pre-bundle, in a project (`name`: its folder) whose addons
 * list `addonsInclude` to pre-bundle (Storybook's `optimizeViteDeps` preset).
 */
const includedIn = async (name: string, addonsInclude: string[]) => {
  const asked: string[] = [];
  const options = optionsOf(`/projects/${name}`, (key, initial) => {
    asked.push(key);
    return key === "optimizeViteDeps" ? addonsInclude : initial;
  });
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

/** The support module's code, as Vite loads it with `command`, the Storybook project in `folder`. */
const supportLoaded = async (command: "build" | "serve", folder: string) => {
  const { configResolved, load } = previewPlugin(
    optionsOf(folder, (_key, initial) => initial),
  );
  if (typeof configResolved !== "function" || typeof load !== "function") {
    throw new Error("the plugin's hooks aren't functions");
  }
  Reflect.apply(configResolved, undefined, [
    { command, server: { fs: { allow: [] } } },
  ]);
  return (await Reflect.apply(load, undefined, [previewSupportId])) as string;
};

test("the project's Vitest settings are in the page's support module", async () => {
  const storybook = path.join(
    import.meta.dirname,
    "../../../../../../storybook",
  );
  for (const command of ["build", "serve"] as const) {
    expect(await supportLoaded(command, storybook)).toContain(
      `vitest: ${JSON.stringify({ hookTimeout: 30_000, testTimeout: 15_000, tags: [] })}`,
    );
  }
}, 30_000);

test("Vitest settings that can't be read stop a build; `storybook dev` serves the error", async () => {
  await expect(supportLoaded("build", "/projects/none")).rejects.toThrow(
    "[@lotun/storybook-cucumber] no Vitest config found",
  );
  expect(await supportLoaded("serve", "/projects/none")).toMatch(
    /vitest: \{"error":"\[@lotun\/storybook-cucumber\] no Vitest config found/,
  );
});
