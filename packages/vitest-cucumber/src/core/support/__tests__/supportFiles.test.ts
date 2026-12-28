import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { slash } from "../../../utils/slash.ts";
import { supportFilesOf } from "../supportFiles.ts";

let root = "";

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "support-files-"));
  for (const file of [
    "support/a.ts",
    "support/b.ts",
    "support/notes.md",
    "support/old/a.ts",
    "support/old/deep/b.ts",
    "steps/a.ts",
  ]) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), "");
  }
});

afterAll(() => rm(root, { recursive: true, force: true }));

/** The files of `globs`, from the root. */
const filesOf = async (...globs: string[]) =>
  (await supportFilesOf(root, globs)).map((file) =>
    slash(path.relative(root, file)),
  );

test("each glob's files sorted, the globs in their order, a file once; a folder, its support files", async () => {
  expect(await filesOf("support/b.ts", "support", "steps/*.ts")).toEqual([
    "support/b.ts",
    "support/a.ts",
    "support/old/a.ts",
    "support/old/deep/b.ts",
    "steps/a.ts",
  ]);
  expect(await filesOf()).toEqual([]);
});

test.for([
  ["a pattern", "!support/old/**"],
  ["a folder", "!support/old"],
  ["a folder, a slash at its end", "!support/old/"],
  ["a folder from here", "!./support/old"],
] as const)(
  "%s negated leaves its files out of every glob, wherever it's written",
  async ([, negated]) => {
    const kept = ["support/a.ts", "support/b.ts", "steps/a.ts"];
    expect(await filesOf("support/**/*.ts", "steps", negated)).toEqual(kept);
    expect(await filesOf(negated, "support", "steps")).toEqual(kept);
  },
);

test("a negated absolute glob, a negated file; `!(…)` a glob, not an exclusion", async () => {
  expect(await filesOf("support", `!${slash(root)}/support/old/**`)).toEqual([
    "support/a.ts",
    "support/b.ts",
  ]);
  expect(await filesOf("**/*.ts", "!**/a.ts")).toEqual([
    "support/b.ts",
    "support/old/deep/b.ts",
  ]);
  expect(await filesOf("support/!(a).ts", "steps/!(b).ts")).toEqual([
    "support/b.ts",
    "steps/a.ts",
  ]);
});

test("negated globs alone: no file", async () => {
  expect(await filesOf("!support/old/**")).toEqual([]);
});
