import path from "node:path";
import { describe, expect, test } from "vitest";
import { addonOptionsKey } from "../addonOptions.ts";
import { cucumberOptionsOf, type PresetOptions } from "../project.ts";

/** Storybook's options to a preset's functions, `cucumber` the addon entry's options. */
const presetOptions = (configDir: string, cucumber?: object): PresetOptions =>
  ({
    configDir,
    presets: {},
    ...(cucumber && { [addonOptionsKey]: cucumber }),
  }) as unknown as PresetOptions;

const configDir = path.resolve("/project/.storybook");

describe("the addon entry's `import` globs, written from the config folder as `stories` are", () => {
  test("are given to the plugin from the project's root, the config folder's parent", () => {
    expect(
      cucumberOptionsOf(
        presetOptions(configDir, {
          import: ["../features/**/*.ts", "../../shared/steps/*.ts"],
        }),
      ).import,
    ).toEqual(["features/**/*.ts", "../shared/steps/*.ts"]);
  });

  test("from a config folder of another name, relative or nested", () => {
    expect(
      cucumberOptionsOf(
        presetOptions("suite/.storybook-features", {
          import: ["../features/**/*.ts", "./steps/*.ts"],
        }),
      ).import,
    ).toEqual(["features/**/*.ts", ".storybook-features/steps/*.ts"]);
  });

  test("an absolute glob stays where it points", () => {
    const glob = path.resolve("/project/features/**/*.ts");
    expect(
      cucumberOptionsOf(presetOptions(configDir, { import: [glob] })).import,
    ).toEqual(["features/**/*.ts"]);
  });

  test("the other options as written", () => {
    expect(
      cucumberOptionsOf(
        presetOptions(configDir, {
          import: ["../features/**/*.ts"],
          strict: false,
          language: "sk",
        }),
      ),
    ).toEqual({ import: ["features/**/*.ts"], strict: false, language: "sk" });
  });

  test("a wrong or missing `import` as written, for the plugin's own check", () => {
    expect(
      cucumberOptionsOf(presetOptions(configDir, { import: "nope" })).import,
    ).toBe("nope");
    expect(cucumberOptionsOf(presetOptions(configDir))).toEqual({});
  });
});
