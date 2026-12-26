import path from "node:path";
import { describe, expect, test } from "vitest";
import { addonOptionsKey } from "../addonOptions.ts";
import {
  cucumberOptionsOf,
  type PresetOptions,
  projectOf,
} from "../project.ts";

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

  test("a negated glob stays one, its `!` in front", () => {
    expect(
      cucumberOptionsOf(
        presetOptions(configDir, {
          import: [
            "../features/**/*.ts",
            "!../features/old",
            "!../(old|draft)/*.ts",
            "../!(old|draft)/*.ts",
          ],
        }),
      ).import,
    ).toEqual([
      "features/**/*.ts",
      "!features/old",
      "!./(old|draft)/*.ts",
      "!(old|draft)/*.ts",
    ]);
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

describe("a Storybook project's plans", () => {
  /** The options of one of the preset's functions, `presetsList` the presets Storybook loaded. */
  const optionsOf = (presetsList: object[], glob: string) =>
    ({
      ...presetOptions(configDir, { import: [glob] }),
      presetsList,
    }) as unknown as PresetOptions;

  test("are one for all the preset's functions", () => {
    const loaded: object[] = [];
    expect(projectOf(optionsOf(loaded, "../features/*.ts"))).toBe(
      projectOf(optionsOf(loaded, "../features/*.ts")),
    );
  });

  test("are made again, with the new options, as Storybook loads its presets again", () => {
    const first = projectOf(optionsOf([], "../old/*.ts"));
    const second = projectOf(optionsOf([], "../new/*.ts"));
    expect(second).not.toBe(first);
    expect(second.configuration.import).toEqual(["new/*.ts"]);
  });
});
