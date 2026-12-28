// The names the addon marks its own things with (`<package>:<name>`), each here once: its package's
// (its entry's in `.storybook/main.ts`, its extension's, its errors' owner: their prefix), a story
// test's run's symbol, its Vite plugins, its virtual modules, a request's events
// (`./devServerRequests.ts`), a title's stand-in. Anywhere.

/** The addon's package. */
export const packageName = "@lotun/storybook-cucumber";

export const named = (name: string) => `${packageName}:${name}`;

/**
 * A story test's run, on its story's context (`../worker/vitest/storyMount.ts` writes it,
 * `../worker/feature.ts` reads it): registered, the same in every copy of the addon.
 */
export const runKey = Symbol.for(named("run"));

/** The preview's Vite plugin (`../core/preset/previewPlugin.ts`). */
export const previewPluginName = named("preview");
/** Story tests' Vite plugin pre-bundling the docs block's packages (`../core/vitest/storyTests.ts`). */
export const docsBlockPluginName = named("docs-block");

/** The preview's support module's id (`../core/preset/supportModule.ts`). */
export const previewSupportId = `\0${named("preview-support")}`;
/** The preview's features map's id (`../core/preset/featuresModule.ts`). */
export const featuresMapId = `\0${named("features")}`;

/** The title a stories file without a literal one is read with (`../core/stories/storiesFile.ts`). */
export const untitled = named("untitled");
