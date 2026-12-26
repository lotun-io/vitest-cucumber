// The code of a function that imports the support files, one after the other (the definitions'
// order), telling its argument, if given, each file as its import starts (one that never ends is
// then known: `../../worker/vitest/workerFixture.ts`). Imported from the feature module itself, so
// Vite reruns it when one changes.
import { stringify } from "../utils/stringify.ts";

/** An async arrow function importing `files` (absolute paths) in order. */
export const importSupportCode = (files: readonly string[]) =>
  [
    "async (loading) => {",
    ...files.map(
      (file) =>
        ` loading?.(${stringify(file)}); await import(${stringify(file)});`,
    ),
    " }",
  ].join("");
