// `storybook dev`: the plugin's invalidations of Storybook's index made between its builds, so
// none is lost. Storybook's `StoryIndexGenerator` (10.6.9, read 2026-11-29) has no lock:
// `getIndexAndStats` builds an index from its cache (`ensureExtracted`: each invalidated file,
// `false`, extracted again, then every `false` entry dropped) and keeps it (`lastIndex`, until the
// next `invalidate`). An `invalidate` that lands while an index is being built is lost: that
// build leaves the file out and is kept, so every request after it (`/index.json`) has an index
// without the file's stories, until another invalidation. The plugin's invalidations come with
// the same save as Storybook's own watcher's (a feature added on a stories file, the other features
// on it out of date): they landed in that window (`e2e/storybookDev.feature`, macOS CI,
// 2026-11-29: "Couldn't find story matching id … after HMR"). So the plugin follows the
// generator's builds (its `getIndexAndStats` wrapped once, as `storybook dev` starts) and
// invalidates once none is in progress: `invalidate` is synchronous, so no build that began before
// it is left to keep an index without the file. Storybook's own watcher has the race too
// (`notes/issues.md`). Main only, Storybook's process.

/** What the plugin uses of Storybook's index generator (`storybook/internal/core-server`). */
export interface IndexGenerator {
  getIndexAndStats: (...args: never[]) => Promise<unknown>;
  invalidate: (importPath: string, removed: boolean) => void;
}

/** Each generator's builds in progress (none followed: not in it). */
const builds = new WeakMap<IndexGenerator, Set<Promise<unknown>>>();

/** Follows `generator`'s builds from now on (once per generator). */
export const followIndexBuilds = (generator: IndexGenerator) => {
  if (builds.has(generator)) {
    return;
  }
  const inProgress = new Set<Promise<unknown>>();
  builds.set(generator, inProgress);
  const build = generator.getIndexAndStats.bind(generator);
  generator.getIndexAndStats = (...args) => {
    const made = build(...args);
    inProgress.add(made);
    const done = () => inProgress.delete(made);
    made.then(done, done);
    return made;
  };
};

/** Invalidates `importPaths` in `generator` once no index is being built (each a file, not removed). */
export const invalidateBetweenBuilds = async (
  generator: IndexGenerator,
  importPaths: readonly string[],
) => {
  followIndexBuilds(generator);
  const inProgress = builds.get(generator) ?? new Set();
  // A build may begin while one is awaited: each is waited for.
  while (inProgress.size > 0) {
    await Promise.allSettled([...inProgress]);
  }
  for (const importPath of importPaths) {
    generator.invalidate(importPath, false);
  }
};
