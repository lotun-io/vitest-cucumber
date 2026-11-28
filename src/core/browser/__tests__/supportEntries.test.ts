import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { glob } from "tinyglobby";
import { afterAll, expect, test } from "vitest";
import { createBrowserHooks } from "../../browserPlugin.ts";
import { supportEntriesOf } from "../supportEntries.ts";

// A project whose folder has glob characters in its name, as Vite globs its entries from it.
const project = mkdtempSync(path.join(tmpdir(), "entries [x] (copy)-"));
const write = (name: string) => {
  const file = path.join(project, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "export {};\n");
  return file.replaceAll("\\", "/");
};
const steps = write("features/steps/a.ts");
const dotted = write("features/.shared/b.ts");
const escaped = write("features/[id]/c.ts");
afterAll(() => {
  rmSync(project, { recursive: true, force: true });
});

/** The files Vite's scanner reads from `entries`: its globbing (tinyglobby's) from the root. */
const scanned = (entries: string[]) =>
  glob(entries, { absolute: true, cwd: project });

test("browser mode: every support file the plugin loads, found as Vite globs its entries: a folder, a dot folder, an escaped glob, a root with glob characters", async () => {
  const { hooks } = createBrowserHooks({
    import: [
      "features/steps",
      "features/.shared/*.ts",
      "features/\\[id\\]/*.ts",
    ],
  });
  const { optimizeDeps } = await hooks.config({ root: project });
  expect((await scanned(optimizeDeps?.entries as string[])).sort()).toEqual(
    [steps, dotted, escaped].sort(),
  );
});

test("a list that can't be made: no entries (its error is the plans')", async () => {
  expect(await supportEntriesOf(Promise.reject(new Error("no")))).toEqual([]);
});
