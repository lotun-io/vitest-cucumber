// Storybook: what the docs block (`../worker/blocks/`, the addon's `/blocks`) needs pre-bundled.
// Its highlighter module (`storybook/internal/components`, `../worker/blocks/highlighter.ts`'
// import; the block itself isn't pre-bundled) is pre-bundled at startup with addon-docs' blocks,
// so both have one copy of it (the language registered on the one `Source` draws with), in
// Storybook's preview (`./preset/previewPlugin.ts`) and in story tests (`./vitest/storyTests.ts`),
// which load the preview's annotations, the block among a `preview.ts`'s imports for its docs
// page: its import alone has Vite find the module as a new dependency, optimize it and reload the
// page (the first docs page loaded again; a story tests' run failing, "Vitest failed to find the
// runner", as the setup file loading `preview.ts` is gone). Only in a project with addon-docs
// (Storybook's `optimizeViteDeps` preset listing its blocks): without it, nothing imports the
// module (a megabyte pre-bundled for no page, its `react-dom` import one a project without React
// can't resolve). Main only.
import type { PresetOptions } from "./project.ts";

/** Storybook's highlighter module, the docs block's. */
const highlighterModule = "storybook/internal/components";

/**
 * addon-docs' blocks, as its preset lists them to pre-bundle (Storybook's `optimizeViteDeps`
 * preset: each addon's list, which Storybook's Vite builder includes): there, addon-docs is among
 * the project's addons.
 */
const docsBlocks = "@storybook/addon-docs/blocks";

/**
 * What the docs block needs pre-bundled in the project of Storybook's `options`: the highlighter
 * where addon-docs is, else nothing.
 */
export const docsBlockInclude = async (options: PresetOptions) => {
  const addonsInclude = await options.presets.apply<string[]>(
    "optimizeViteDeps",
    [],
  );
  return addonsInclude.includes(docsBlocks) ? [highlighterModule] : [];
};
