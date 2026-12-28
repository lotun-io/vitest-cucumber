import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, onTestFinished, test } from "vitest";
import { addonOptionsKey } from "../addonOptions.ts";
import {
  cucumberOptionsOf,
  type PresetOptions,
  projectOf,
} from "../project.ts";
import { csfIndexer } from "../stories/__tests__/csfIndexer.ts";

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

  test("the project's folder is `.`, never an empty glob (the disk's root)", () => {
    expect(
      cucumberOptionsOf(presetOptions(configDir, { import: ["..", "../"] }))
        .import,
    ).toEqual([".", "."]);
  });

  test("an empty one is left out, not made the config folder", () => {
    expect(
      cucumberOptionsOf(
        presetOptions(configDir, { import: ["", "../features/support"] }),
      ).import,
    ).toEqual(["features/support"]);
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

  test("have the preview's features map: each stories file's features by its meta's id, one titled as what every object has (`Constructor`) too", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "storybook-project-"));
    onTestFinished(() => {
      rmSync(root, { recursive: true, force: true });
    });
    const file = (name: string, content: string) => {
      const written = path.join(root, name);
      mkdirSync(path.dirname(written), { recursive: true });
      writeFileSync(written, content);
      return written;
    };
    const config = path.join(root, ".storybook");
    mkdirSync(config);
    file(
      "support/storybook.ts",
      [
        'Given("the stories of {storybook:storiesFile}", () => {});',
        'Given("the {storybook:story} story", () => {});',
      ].join("\n"),
    );
    file(
      "src/A.stories.ts",
      'export default { title: "Constructor" };\nexport const Default = {};\n',
    );
    const feature = file(
      "src/A.feature",
      'Feature: A\n  Scenario: s\n    Given the stories of "src/A.stories.ts"\n    And the "Default" story\n',
    );
    /** What Storybook's presets give: its `stories`, its own indexers. */
    const given: Record<string, unknown> = {
      stories: ["../src/*.stories.ts", "../src/*.feature"],
      experimental_indexers: [csfIndexer],
    };
    const { storybookPlans, featuresMap } = projectOf({
      ...presetOptions(config, { import: ["../support"] }),
      presets: {
        apply: (key: string, initial: unknown) =>
          Promise.resolve(given[key] ?? initial),
      },
      presetsList: [],
    } as unknown as PresetOptions);
    // As Storybook's index asks for it: linked to its stories file.
    expect(await storybookPlans.storybookPlanOf(feature)).not.toHaveProperty(
      "error",
    );
    expect(await featuresMap.load()).toContain(
      '[["constructor",[{"uri":"src/A.feature"',
    );
  });
});
