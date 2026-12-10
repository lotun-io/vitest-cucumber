import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, test } from "vitest";
import { slash } from "../../../utils/slash.ts";
import { createFeaturePlans } from "../plans.ts";

const root = slash(mkdtempSync(path.join(tmpdir(), "plans-")));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

const file = (name: string, content = "") => {
  const id = `${root}/${name}`;
  mkdirSync(path.dirname(id), { recursive: true });
  writeFileSync(id, content);
  return id;
};

/** The project's feature plans; its support code the `support` folder's (`import`). */
const plans = (folder = root, readsCompatibility?: () => boolean) =>
  createFeaturePlans({
    root: () => folder,
    configuration: { language: "en", import: ["support"] },
    readsCompatibility,
  });

const tagged = "@smoke\nFeature: A\n  @one\n  Scenario: s\n    Given a step\n";

test("tagsOf and planOf: made once per text, again for another", () => {
  const all = plans();
  const id = `${root}/a.feature`;
  expect(all.tagsOf(id, tagged)).toEqual(["@smoke", "@one"]);
  const plan = all.planOf(id, tagged);
  expect(plan.gherkin?.pickles).toHaveLength(1);
  expect(plan.gherkin?.document.uri).toBe("a.feature");
  expect(all.planOf(id, tagged)).toBe(plan);
  const other = tagged.replace("@one", "@two");
  expect(all.tagsOf(id, other)).toEqual(["@smoke", "@two"]);
  expect(all.planOf(id, other)).not.toBe(plan);
});

test("the support files: listed once, again after the cache's clear(); kept across it, a text's plan", async () => {
  const all = plans();
  const a = file("support/a.ts");
  expect(await all.supportFiles()).toEqual([a]);
  const b = file("support/b.ts");
  expect(await all.supportFiles()).toEqual([a]);
  const plan = all.planOf(`${root}/c.feature`, tagged);
  all.cache.clear();
  expect(await all.supportFiles()).toEqual([a, b]);
  expect(all.planOf(`${root}/c.feature`, tagged)).toBe(plan);
});

test("onFileChange: a file added or deleted lists the support files again, whether the list is another", async () => {
  const all = plans();
  const first = file("support/one.ts");
  await all.supportFiles();
  // A file that isn't a support file: the same list.
  const other = file("notes.txt");
  expect(await all.onFileChange("add", other)).toEqual({
    supportFilesChanged: false,
    compatibilityChanged: false,
  });
  const added = file("support/two.ts");
  expect(await all.onFileChange("add", added)).toEqual({
    supportFilesChanged: true,
    compatibilityChanged: false,
  });
  expect(await all.supportFiles()).toContain(added);
  // A support file's own change: Vitest's (its importers made again).
  expect(await all.onFileChange("change", first)).toEqual({
    supportFilesChanged: false,
    compatibilityChanged: false,
  });
  rmSync(added);
  expect(await all.onFileChange("unlink", added)).toEqual({
    supportFilesChanged: true,
    compatibilityChanged: false,
  });
  expect(await all.supportFiles()).not.toContain(added);
});

test("onFileChange: a feature file deleted drops what its text made; the support files untouched", async () => {
  const all = plans();
  const id = `${root}/d.feature`;
  const plan = all.planOf(id, tagged);
  expect(await all.onFileChange("change", id)).toEqual({
    supportFilesChanged: false,
    compatibilityChanged: false,
  });
  expect(all.planOf(id, tagged)).toBe(plan);
  expect(await all.onFileChange("unlink", id)).toEqual({
    supportFilesChanged: false,
    compatibilityChanged: false,
  });
  expect(all.planOf(id, tagged)).not.toBe(plan);
});

test("compatibility: the support files' defineSupport calls, read again as one changes, where it's read", async () => {
  const folder = `${root}/compatible`;
  const at = (name: string) => `${folder}/${name}`;
  const call = `import { defineSupport } from "@lotun/vitest-cucumber";
defineSupport({ compatibility: ["@cucumber/cucumber"] });
`;
  const world = file("compatible/support/world.ts");
  const all = plans(folder, () => true);
  expect(await all.compatibility()).toEqual([]);
  writeFileSync(world, call);
  expect(await all.onFileChange("change", world)).toEqual({
    supportFilesChanged: false,
    compatibilityChanged: true,
  });
  expect(await all.compatibility()).toEqual(["@cucumber/cucumber"]);
  // Another file saying it too: the same libraries.
  file("compatible/support/steps.ts", call);
  expect(await all.onFileChange("add", at("support/steps.ts"))).toEqual({
    supportFilesChanged: true,
    compatibilityChanged: false,
  });
  // A value it can't read: every feature's error, as the plan's.
  writeFileSync(world, call.replace('["@cucumber/cucumber"]', "libraries"));
  expect(await all.onFileChange("change", world)).toMatchObject({
    compatibilityChanged: true,
  });
  await expect(all.compatibility()).rejects.toThrow("libraries can't be");
  // Not read (browser mode, an extension's plugin): never another.
  const unread = plans(folder);
  expect(await unread.onFileChange("change", world)).toEqual({
    supportFilesChanged: false,
    compatibilityChanged: false,
  });
});
