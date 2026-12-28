// The code of a function that imports the support files, one after the other (the definitions'
// order), telling its argument, if given, each file as its import starts (one that never ends is
// then known: `../../worker/vitest/workerFixture.ts`). The imports are written in the module
// that has this code (a feature's test module, the addon's support module in Storybook's preview), so
// Vitest reruns a feature as one of them changes. Main only.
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
