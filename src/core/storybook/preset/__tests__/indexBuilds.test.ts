import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { normalizeStoriesEntry } from "storybook/internal/common";
import { StoryIndexGenerator } from "storybook/internal/core-server";
import type { Indexer } from "storybook/internal/types";
import { afterAll, expect, test } from "vitest";
import { followIndexBuilds, invalidateBetweenBuilds } from "../indexBuilds.ts";

const root = mkdtempSync(path.join(tmpdir(), "index-builds-"));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/**
 * Storybook's own index generator on a project of two feature files, `a` and `b`, a story each,
 * indexed by an indexer that can be held: `hold(name)` holds that file's indexing until its
 * `release()`, as a slow indexer keeps a build in progress.
 */
const project = async (name: string) => {
  const dir = path.join(root, name);
  mkdirSync(path.join(dir, ".storybook"), { recursive: true });
  mkdirSync(path.join(dir, "features"), { recursive: true });
  for (const file of ["a", "b"]) {
    writeFileSync(path.join(dir, "features", `${file}.feature`), "");
  }
  const held = new Map<string, Promise<void>>();
  const indexer: Indexer = {
    test: /\.feature$/,
    createIndex: async (fileName) => {
      const file = path.basename(fileName, ".feature");
      await held.get(file);
      return [
        { type: "story", importPath: fileName, exportName: "S", title: file },
      ];
    },
  };
  const configDir = path.join(dir, ".storybook");
  const generator = new StoryIndexGenerator(
    [
      normalizeStoriesEntry("../features/*.feature", {
        configDir,
        workingDir: dir,
      }),
    ],
    { workingDir: dir, configDir, indexers: [indexer], docs: {} },
  );
  await generator.initialize();
  return {
    generator,
    /** The index's story ids. */
    ids: async () => Object.keys((await generator.getIndex()).entries).sort(),
    hold: (file: string) => {
      let release = (): void => undefined;
      held.set(file, new Promise((resolve) => (release = resolve)));
      return () => {
        held.delete(file);
        release();
      };
    },
  };
};

test("Storybook's generator loses a file invalidated while an index is being built: that build leaves it out, and is kept", async () => {
  const { generator, ids, hold } = await project("lost");
  expect(await ids()).toEqual(["a--s", "b--s"]);
  // Its watcher's: `a` changed, its index being built (`a`'s indexing slow).
  const release = hold("a");
  generator.invalidate("./features/a.feature", false);
  const building = generator.getIndex();
  // Then another invalidation, as the plugin's came: `b`, while that build is in progress.
  await new Promise((resolve) => setTimeout(resolve, 20));
  generator.invalidate("./features/b.feature", false);
  release();
  await building;
  // `b`'s story is gone, from that build and every request after it (its entry, left invalidated
  // by the stories' pass, is taken by the docs' pass: a docs entry, no story).
  expect(await ids()).not.toContain("b--s");
});

test("invalidated between builds (`invalidateBetweenBuilds`): the file is indexed again, nothing lost", async () => {
  const { generator, ids, hold } = await project("kept");
  // As the plugin does from `storybook dev`'s start.
  followIndexBuilds(generator);
  expect(await ids()).toEqual(["a--s", "b--s"]);
  const release = hold("a");
  generator.invalidate("./features/a.feature", false);
  const building = generator.getIndex();
  await new Promise((resolve) => setTimeout(resolve, 20));
  // The plugin's invalidation waits for the build in progress.
  let invalidated = false;
  const invalidating = invalidateBetweenBuilds(generator, [
    "./features/b.feature",
  ]).then(() => {
    invalidated = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(invalidated).toBe(false);
  release();
  await building;
  await invalidating;
  expect(invalidated).toBe(true);
  expect(await ids()).toEqual(["a--s", "b--s"]);
});

test("no build in progress: invalidated at once", async () => {
  const { generator, ids } = await project("idle");
  followIndexBuilds(generator);
  expect(await ids()).toEqual(["a--s", "b--s"]);
  await invalidateBetweenBuilds(generator, ["./features/b.feature"]);
  expect(await ids()).toEqual(["a--s", "b--s"]);
});
