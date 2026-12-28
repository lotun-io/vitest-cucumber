// Whether a file is a feature file: Gherkin (`.feature`), or Gherkin in Markdown (`.feature.md`), as
// cucumber reads them (its media type by the extension: `../feature/plan.ts`). A module id is a
// feature file's own module as it is: with a query (its text, `?raw`; its URL, `?url`) it's
// another module, Vite's, and the pattern, at the id's end, doesn't match it. Main only.

/** A feature file's extension, at its name's end. */
export const featureFilePattern = /\.feature(\.md)?$/;

/** Whether `file` is a feature file. */
export const isFeatureFile = (file: string) => featureFilePattern.test(file);
