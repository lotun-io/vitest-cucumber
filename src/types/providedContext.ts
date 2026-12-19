// What the plugin provides its workers (Vitest's `provide`/`inject`). Anywhere. A module (its
// `export {}`), so its `declare module "vitest"` augments Vitest's types: in a script it would
// declare a module "vitest" of its own, Vitest's exports gone (under `moduleResolution: "bundler"`,
// where a file is a module only by its imports and exports).

declare module "vitest" {
  interface ProvidedContext {
    vitestCucumber: {
      /** Whether a worker runs one feature file (Vitest's `isolate`). */
      isolate: boolean;
      /** Whether Vitest's output has colors: cucumber's summaries have them then. */
      colors: boolean;
      /**
       * Vitest's `maxWorkers`: cucumber's `CUCUMBER_TOTAL_WORKERS` (node mode's
       * `cucumberCompatibility()`).
       */
      maxWorkers: number;
      /**
       * Vitest's `hookTimeout`, `0` for none (`Infinity` too: provided values cross as JSON): the
       * plugin's own timeout of a file's `beforeAll` and `afterAll` (`worker/vitest/runHookTimeouts.ts`).
       */
      hookTimeout: number;
    };
  }
}

export {};
