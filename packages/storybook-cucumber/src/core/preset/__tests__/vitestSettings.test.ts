// The Storybook project's Vitest settings (`../vitestSettings.ts`): the config found among several,
// then this repository's own Storybook projects read by the real process, and what can't be read.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { vitestRootOf, vitestSettingsOf } from "../vitestSettings.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "vitest-settings-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const storybook = "plugins: [storybookTest({ configDir })]";
/** The folder found from `packages/ui/.storybook` with `files`, from the root. */
const found = async (files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  const folder = vitestRootOf(path.join(root, "packages/ui/.storybook"), root);
  return folder && path.relative(root, folder);
};

test("the nearest config naming Storybook's plugin, up to the project's root", async () => {
  expect(await found({})).toBeUndefined();
  expect(
    await found({ "package.json": "{}", "vitest.config.mts": storybook }),
  ).toBe("");
  expect(await found({ "packages/ui/vite.config.ts": "" })).toBe("");
  expect(await found({ "packages/vitest.config.js": storybook })).toBe(
    "packages",
  );
});

test("none naming it (a config made elsewhere): the nearest there is", async () => {
  expect(
    await found({ "vitest.config.ts": "", "packages/ui/vite.config.ts": "" }),
  ).toBe(path.join("packages", "ui"));
});

const repository = path.join(import.meta.dirname, "../../../../../..");

test("a Storybook project's timeouts and tags, read in a process of its own", async () => {
  expect(
    await vitestSettingsOf(path.join(repository, "storybook/.storybook")),
  ).toEqual({
    settings: { testTimeout: 15_000, hookTimeout: 30_000, tags: [] },
  });
}, 30_000);

test("a config without the project of this Storybook: the addon's error", async () => {
  const configDir = path.join(repository, "storybook/other/.storybook");
  const read = await vitestSettingsOf(configDir);
  expect("error" in read && read.error.message).toMatch(
    /^\[@lotun\/storybook-cucumber\] the Vitest config in .+ has no project for this Storybook, add Storybook's storybookTest plugin to one \(its configDir: .+\)$/,
  );
}, 30_000);
