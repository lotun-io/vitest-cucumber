// The preset of `@lotun/storybook-cucumber` (Storybook loads its `/preset`). Its options are its
// addon entry's (`cucumber({ … })` in `.storybook/main.ts`: `./config.ts`). It gives our indexer for
// feature files (`./preset/indexer.ts`), and Storybook's own preview its plugin and annotation. The Vitest addon's runs load presets too: there, its
// `viteFinal` gives the Storybook project's story tests' plugins (`./vitest/storyTests.ts`). Storybook loads this module, no one else: its imports of Storybook's
// are static.
import { globalsMapShift } from "./preset/globalsMapShift.ts";
import { featureIndexer, type Indexer } from "./preset/indexer.ts";
import { previewPlugin } from "./preset/previewPlugin.ts";
import type { PresetOptions } from "./project.ts";
import { ownModule } from "./utils/ownModule.ts";
import { storyTestsPlugins } from "./vitest/storyTests.ts";

/** Storybook's indexers, and ours for feature files first (`./preset/indexer.ts`). */
export const experimental_indexers = async (
  existing: Indexer[] = [],
  options: PresetOptions,
): Promise<Indexer[]> => [featureIndexer(options), ...existing];

/**
 * The preview's annotations: in Storybook's own preview (not the Vitest addon's runs, `VITEST`
 * set: story tests run the support code in Vitest's worker fixture), ours (`../worker/preview/annotation.ts`:
 * the BeforeAll and AfterAll hooks as the project's `beforeAll`).
 */
export const previewAnnotations = (entries: string[] = []) =>
  process.env.VITEST
    ? entries
    : [...entries, ownModule("worker/preview/annotation")];

/**
 * The Vite config's plugins: in the Vitest addon's runs (which add a preset's `viteFinal` plugins
 * to the Storybook project), the project's story tests' plugins, from Storybook's options (the
 * addon entry's among them); in Storybook's own process, the preview's (`./preset/previewPlugin.ts`,
 * and `./preset/globalsMapShift.ts` after Storybook's own: storybookjs/storybook#38088).
 */
export const viteFinal = async (
  config: { plugins?: unknown[] },
  options: PresetOptions,
) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ...(process.env.VITEST
      ? storyTestsPlugins(options)
      : [previewPlugin(options), globalsMapShift()]),
  ],
});
