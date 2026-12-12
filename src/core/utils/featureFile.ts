// Whether a file is a feature file: Gherkin (`.feature`), or Gherkin in Markdown (`.feature.md`), as
// cucumber reads them (its media type by the extension: `../feature/plan.ts`).

/** A feature file's extension, at its name's end. */
export const featureFilePattern = /\.feature(\.md)?$/;

/** Whether `file` is a feature file. */
export const isFeatureFile = (file: string) => featureFilePattern.test(file);
