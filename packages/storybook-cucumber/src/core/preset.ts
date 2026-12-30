// The preset of `@lotun/storybook-cucumber` (Storybook loads its `/preset`). Its options are its
// addon entry's (`cucumber({ … })` in `.storybook/main.ts`: `./config.ts`). It gives our indexer for
// feature files (`./preset/indexer.ts`), and Storybook's own preview its plugin. The Vitest addon's
// runs load presets too: there, its `viteFinal` gives the Storybook project's story tests' plugins
// (`./vitest/storyTests.ts`). The preview's annotations are the package's `/preview`
// (`../worker/preview/index.ts`), which Storybook finds by the entry's name. Storybook loads this
// module, no one else: its imports of Storybook's are static. Main only.
import { featureIndexer } from "./preset/indexer.ts";
import { previewPlugin } from "./preset/previewPlugin.ts";
import { isStoryTests, type PresetOptions } from "./project.ts";
import type { Indexer } from "./stories/indexEntries.ts";
import { storyTestsPlugins } from "./vitest/storyTests.ts";

/** Storybook's indexers, and ours for feature files first (`./preset/indexer.ts`). */
export const experimental_indexers = async (
  existing: Indexer[] = [],
  options: PresetOptions,
): Promise<Indexer[]> => [featureIndexer(options), ...existing];

/**
 * The Vite config's plugins: in the Vitest addon's runs (which add a preset's `viteFinal` plugins
 * to the Storybook project), the project's story tests' plugins, from Storybook's options (the
 * addon entry's among them); in Storybook's own process, the preview's (`./preset/previewPlugin.ts`).
 * Which it is: `isStoryTests`.
 */
export const viteFinal = async (
  config: { plugins?: unknown[] },
  options: PresetOptions,
) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ...(isStoryTests(options)
      ? storyTestsPlugins(options)
      : [previewPlugin(options)]),
  ],
});
