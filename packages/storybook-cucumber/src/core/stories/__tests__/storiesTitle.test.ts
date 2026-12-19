import path from "node:path";
import { expect, test } from "vitest";
import type { PresetOptions } from "../../project.ts";
import { createTitleOf, titleOfStorybook } from "../storiesTitle.ts";

const project = path.join(process.cwd(), "a-project");
const file = (name: string) => path.join(project, name);

test("Storybook's automatic title of a stories file: its path from the folder of the `stories` pattern that matches it, as Storybook cleans it; no pattern matches it: none", async () => {
  const asked = { stories: 0 };
  // The preset's: Storybook's `stories`, written from its config folder.
  const titleOf = createTitleOf(() => {
    asked.stories += 1;
    return Promise.resolve({
      from: path.join(project, ".storybook"),
      entries: [
        "../src/**/*.stories.@(ts|tsx)",
        "../@(src|features)/**/*.feature",
      ],
    });
  });
  expect(await titleOf(file("src/stories/Auto.stories.ts"))).toBe(
    "stories/Auto",
  );
  // Named as its folder, or `index`: the folder's name.
  expect(await titleOf(file("src/parts/Card/Card.stories.tsx"))).toBe(
    "parts/Card",
  );
  expect(await titleOf(file("src/parts/Card/index.stories.ts"))).toBe(
    "parts/Card",
  );
  expect(await titleOf(file("lib/Unlisted.stories.ts"))).toBeUndefined();
  // Storybook's `stories` are read once.
  expect(asked.stories).toBe(1);
});

test("Storybook's `stories` failing to be read: each title asked meanwhile fails with it, the next ask reads them again", async () => {
  let asked = 0;
  const titleOf = createTitleOf(() => {
    asked += 1;
    return asked === 1
      ? Promise.reject(new Error("main.ts's stories failed"))
      : Promise.resolve({
          from: path.join(project, ".storybook"),
          entries: ["../src/**/*.stories.ts"],
        });
  });
  const failed = [
    titleOf(file("src/A.stories.ts")),
    titleOf(file("src/B.stories.ts")),
  ];
  for (const title of failed) {
    await expect(title).rejects.toThrow("main.ts's stories failed");
  }
  expect(asked).toBe(1);
  expect(await titleOf(file("src/A.stories.ts"))).toBe("A");
  expect(await titleOf(file("src/B.stories.ts"))).toBe("B");
  expect(asked).toBe(2);
});

test("from Storybook's options, as both hosts have them: its `stories` (its presets'), written from its config folder, asked at the first title", async () => {
  const asked: string[] = [];
  const options = {
    configDir: path.join(project, ".storybook"),
    presets: {
      apply: (name: string) => {
        asked.push(name);
        return Promise.resolve(["../src/**/*.stories.@(ts|tsx)"]);
      },
    },
  } as unknown as PresetOptions;
  const titleOf = titleOfStorybook(options);
  expect(asked).toEqual([]);
  expect(await titleOf(file("src/stories/Auto.stories.ts"))).toBe(
    "stories/Auto",
  );
  expect(await titleOf(file("lib/Unlisted.stories.ts"))).toBeUndefined();
  expect(asked).toEqual(["stories"]);
});

test("with the pattern's `titlePrefix`, as Storybook titles a stories file: its automatic title and a written one; no pattern matches it: none, written or not", async () => {
  const titleOf = createTitleOf(() =>
    Promise.resolve({
      from: path.join(project, ".storybook"),
      entries: [
        { directory: "../src", files: "**/*.stories.ts", titlePrefix: "App" },
      ],
    }),
  );
  expect(await titleOf(file("src/stories/Auto.stories.ts"))).toBe(
    "App/stories/Auto",
  );
  expect(
    await titleOf(file("src/stories/Auto.stories.ts"), "Shop/Payment"),
  ).toBe("App/Shop/Payment");
  expect(
    await titleOf(file("lib/Unlisted.stories.ts"), "Shop/Payment"),
  ).toBeUndefined();
  expect(await titleOf(file("lib/Unlisted.stories.ts"))).toBeUndefined();
});
