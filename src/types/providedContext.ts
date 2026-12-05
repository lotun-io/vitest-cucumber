// What the plugin provides its workers (Vitest's `provide`/`inject`). Anywhere. A module (its
// `import`), so its `declare module "vitest"` augments Vitest's types: in a script it would
// declare a module "vitest" of its own, Vitest's exports gone (under `moduleResolution: "bundler"`,
// where a file is a module only by its imports and exports).
import type { RunOptions } from "./feature.ts";

declare module "vitest" {
  interface ProvidedContext {
    vitestCucumber: {
      /** Whether a worker runs one feature file (Vitest's `isolate`). */
      isolate: boolean;
      /** Whether Vitest's output has colors: cucumber's summaries have them then. */
      colors: boolean;
      /** Support code written for other libraries (the plugin's `compatibility`): the setup file's. */
      compatibility: RunOptions["compatibility"];
      /** Vitest's `maxWorkers`: cucumber's `CUCUMBER_TOTAL_WORKERS` (`compatibility`, node mode). */
      maxWorkers: number;
    };
  }
}
