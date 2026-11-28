import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { glob } from "tinyglobby";
import { afterAll, expect, test } from "vitest";
import { rootedGlob } from "../rootedGlob.ts";

// A project whose folder has glob characters in its name.
const project = mkdtempSync(path.join(tmpdir(), "rooted [x] (copy)-"));
const write = (name: string) => {
  const file = path.join(project, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "export {};\n");
  return file.replaceAll("\\", "/");
};
const steps = write("features/steps/a.ts");
const escaped = write("features/[id]/c.ts");
afterAll(() => {
  rmSync(project, { recursive: true, force: true });
});

/** The files Vite's scanner reads from an entry: its globbing (tinyglobby's), from a root of its own. */
const scanned = (entry: string) =>
  glob([entry], { absolute: true, cwd: tmpdir() });

test("a glob from a root with glob characters: the root escaped, the glob as written (its escapes kept)", async () => {
  expect(await scanned(rootedGlob(project, "features/steps/*.ts"))).toEqual([
    steps,
  ]);
  expect(await scanned(rootedGlob(project, "features/\\[id\\]/*.ts"))).toEqual([
    escaped,
  ]);
});

test("an absolute glob: as it is", () => {
  const absolute = path.join(project, "features/*.ts");
  expect(rootedGlob(project, absolute)).toBe(absolute);
});
