import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from "vitest";
import { addonOptionsKey } from "../addonOptions.ts";
import { experimental_indexers, viteFinal } from "../preset.ts";
import type { PresetOptions } from "../project.ts";

/** Who loads the presets: `VITEST` in its process, and whether its options have an `outputDir`. */
const loaders = {
  storybook: { vitest: undefined, outputDir: "/out" },
  "storybook, started by Vitest": { vitest: "true", outputDir: "/out" },
  "the Vitest addon": { vitest: "true", outputDir: undefined },
};

/** The options `loader` gives the presets, of a project whose one feature can't be parsed. */
const optionsOf = (root: string, { outputDir }: { outputDir?: string }) =>
  ({
    configDir: path.join(root, ".storybook"),
    ...(outputDir !== undefined && { outputDir }),
    presets: { apply: (_key: string, initial: unknown) => initial },
    presetsList: [],
    [addonOptionsKey]: { import: ["../support/*.ts"] },
  }) as unknown as PresetOptions;

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "storybook-preset-"));
  mkdirSync(path.join(root, ".storybook"));
  writeFileSync(path.join(root, "broken.feature"), "Feature: A\n  Scenari\n");
  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/** What our presets give `loader`: the names of their Vite plugins, a broken feature's stories. */
const given = (loader: keyof typeof loaders) => {
  const { vitest, outputDir } = loaders[loader];
  vi.stubEnv("VITEST", vitest);
  const options = optionsOf(root, { outputDir });
  return {
    plugins: async () => {
      const { plugins } = await viteFinal({}, options);
      return (plugins.flat(5) as { name: string }[]).map(({ name }) => name);
    },
    stories: async () => {
      const [indexer] = await experimental_indexers([], options);
      return indexer?.createIndex(path.join(root, "broken.feature"), {
        makeTitle: () => "A",
      });
    },
  };
};

test.each(["storybook", "storybook, started by Vitest"] as const)(
  "%s: the preview's plugin, and a broken feature stops it",
  async (loader) => {
    const { plugins, stories } = given(loader);
    expect(await plugins()).toEqual(["@lotun/storybook-cucumber:preview"]);
    await expect(stories()).rejects.toThrow("broken.feature");
  },
);

test("the Vitest addon: the story tests' plugins, and a broken feature is one hidden story", async () => {
  const { plugins, stories } = given("the Vitest addon");
  expect(await plugins()).toContain("@lotun/storybook-cucumber:story-tests");
  expect(await stories()).toHaveLength(1);
});
