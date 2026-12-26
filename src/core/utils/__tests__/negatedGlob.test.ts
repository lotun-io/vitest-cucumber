import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { glob } from "tinyglobby";
import { expect, onTestFinished, test } from "vitest";
import { isNegated, withGlobPath } from "../negatedGlob.ts";

test("a negated glob is one tinyglobby leaves files out by", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "negated-glob-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, "old"));
  for (const file of ["a.ts", "b.ts", "old/a.ts"]) {
    await writeFile(path.join(dir, file), "");
  }
  for (const [pattern, negated] of [
    ["a.ts", false],
    ["!a.ts", true],
    ["!./(a|b).ts", true],
    ["!(a|b).ts", false],
    ["!old/**", true],
  ] as const) {
    expect(isNegated(pattern), pattern).toBe(negated);
    // Next to a glob of every file: fewer files only where it's negated.
    const files = await glob(["**/*.ts", pattern], { cwd: dir });
    expect(files.length < 3, pattern).toBe(negated);
  }
  expect(isNegated("!!old/a.ts")).toBe(true);
});

test("a glob's path changed: its leading `!`s stay in front, and it reads as it did", () => {
  const inFeatures = (glob: string) =>
    withGlobPath(glob, (from) => `features/${from}`);
  expect(inFeatures("a.ts")).toBe("features/a.ts");
  expect(inFeatures("!old/**")).toBe("!features/old/**");
  expect(inFeatures("!!old/a.ts")).toBe("!!features/old/a.ts");
  expect(inFeatures("!(a|b).ts")).toBe("features/!(a|b).ts");
  const normalized = (glob: string) => withGlobPath(glob, path.posix.normalize);
  expect(normalized("!./(a|b).ts")).toBe("!./(a|b).ts");
  expect(normalized("./!a.ts")).toBe("./!a.ts");
  expect(normalized("./!(a|b).ts")).toBe("!(a|b).ts");
});
