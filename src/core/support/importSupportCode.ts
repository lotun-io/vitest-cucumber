// The code of a function that imports the support files, one after the other (the definitions'
// order). Imported from the feature module itself, so Vite reruns it when one changes.
import { stringify } from "../utils/stringify.ts";

/** An async arrow function importing `files` (absolute paths) in order. */
export const importSupportCode = (files: readonly string[]) =>
  [
    "async () => {",
    ...files.map((file) => ` await import(${stringify(file)});`),
    " }",
  ].join("");
