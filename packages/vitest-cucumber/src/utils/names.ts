// The names the plugin marks its own things with (`<package>:<name>`), each here once: its package's,
// its errors' prefix and its Vite plugin's name too; the registered symbols (`Symbol.for`: the same in
// every copy of the plugin), its other Vite plugins, its virtual module. Anywhere.

/** The plugin's package. */
export const packageName = "@lotun/vitest-cucumber";

const named = (name: string) => `${packageName}:${name}`;

/** An instance's mark, in its Vite plugin's `api` (`../core/plugin/instances.ts`). */
export const instanceKey = Symbol.for(named("instance"));
/** An extension's function, on what `createExtension()` returns (`../worker/support/defineSupport.ts`). */
export const extensionKey = Symbol.for(named("extension"));
/** The worker's runner, on Vitest's `TestRunner` (`../worker/vitest/vitestRunner.ts`). */
export const runnerKey = Symbol.for(named("runner"));
/** The recording going on, on `globalThis` (`../worker/support/recording.ts`). */
export const recordingKey = Symbol.for(named("recording"));

/** `cucumberCompatibility()`'s Vite plugin. */
export const compatibilityPlugin = named("compatibility");

/** What `@cucumber/cucumber` resolves to with it (`../core/plugin/compatibility.ts`). */
export const cucumberModuleId = `\0${named("cucumber")}`;
