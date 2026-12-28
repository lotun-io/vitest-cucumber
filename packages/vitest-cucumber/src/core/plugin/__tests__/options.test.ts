import { expect, test } from "vitest";
import type { CucumberOptions } from "../../../types/options.ts";
import { configurationOf } from "../options.ts";

/** The `import` option as the plugin keeps it, `globs` as a config gives them. */
const importOf = (globs: unknown[], platform?: NodeJS.Platform) =>
  configurationOf({ import: globs } as CucumberOptions, platform).import;

test("an empty `import` entry is left out, the others kept in order", () => {
  expect(importOf(["", "b/*.ts", undefined, "a", null, false])).toEqual([
    "b/*.ts",
    "a",
  ]);
  expect(importOf([""])).toEqual([]);
});

test("an `import` entry that's neither empty nor text is an error", () => {
  expect(() => importOf(["a", 1])).toThrow(
    `the "import" option should be an array of your support code's globs`,
  );
});

test("on Windows an `import` glob's `\\` is a `/`, elsewhere as written", () => {
  expect(importOf([String.raw`features\*.ts`], "win32")).toEqual([
    "features/*.ts",
  ]);
  expect(importOf([String.raw`features\*.ts`], "linux")).toEqual([
    String.raw`features\*.ts`,
  ]);
});
