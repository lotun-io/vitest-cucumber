// `@lotun/storybook-cucumber/preview`: the addon's preview annotations, as Storybook expects of an
// addon's `./preview`. Its `beforeAll` (Storybook's project hook, before any story renders) loads
// the support code and runs the BeforeAll hooks, and gives back the AfterAll hooks as its cleanup
// (which Storybook runs only as it sets its annotations up again in place, never on a reload or a
// closed tab). If they fail, nothing to clean up, and the error is each story's (its play runs them
// again, `./runtime.ts`), not Storybook's: Storybook shows a project `beforeAll`'s error, then
// throws it again, a rejection nobody handles in the page.
// How a page gets it: with a classic preview, Storybook adds it by itself (`cucumber(options)`'s
// entry is named after the package, and Storybook adds a `<name>/preview` it finds); with
// `definePreview` (CSF factories), whose page has only what `preview.ts` lists, the project lists
// `cucumber()` (or the module itself, as `storybook add` writes it) in its `addons`. Story tests load
// it too (the Vitest addon applies the same annotations), where the support code isn't served (the
// placeholder's `undefined`, `./supportModule.ts`: the preset's plugin serves it in Storybook's own
// process alone) and the plugin runs the hooks: there it does nothing. The runtime is imported only
// once the support code is served. Browser-safe.
import type { PreviewAddon } from "storybook/internal/csf";
import { previewSupport } from "./support.ts";

/** Storybook's project `beforeAll`: the BeforeAll hooks, the AfterAll hooks its cleanup. */
export const beforeAll = async () => {
  if (!(await previewSupport())) {
    return undefined;
  }
  const runtime = await import("./runtime.ts");
  try {
    await runtime.beforeAll();
  } catch {
    return undefined;
  }
  return runtime.afterAll;
};

/**
 * The addon's preview part, for `definePreview`'s `addons` (`addons: [cucumber()]`): Storybook's
 * `definePreviewAddon` of these annotations, which returns them as they are.
 */
export const cucumber = (): PreviewAddon => ({ beforeAll });

export default cucumber;
