import path from "node:path";
import { expect, test } from "vitest";
import type { PresetOptions } from "../../project.ts";
import { storiesFolders } from "../storiesFolders.ts";

/** The folders of `stories`, Storybook's config folder `<here>/web/.storybook`, from here, with `/`. */
const foldersOf = async (stories: unknown[]) => {
  const options = {
    configDir: path.resolve("web/.storybook"),
    presets: { apply: () => Promise.resolve(stories) },
  } as unknown as PresetOptions;
  return (await storiesFolders(options)).map((folder) =>
    path.relative(process.cwd(), folder).replaceAll(path.sep, "/"),
  );
};

test("each `stories` entry's folder, however it's written: a glob, a file, an object", async () => {
  expect(
    await foldersOf([
      "../features/**/*.feature",
      "../../ui/src/**/*.stories.ts",
      "../../ui/other/Button.stories.ts",
      { directory: "../../kit/src", files: "**/*.stories.ts" },
    ]),
  ).toEqual(["web/features", "ui/src", "ui/other", "kit/src"]);
});
