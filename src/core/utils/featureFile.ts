// Whether a file is a feature file: Gherkin (`.feature`), or Gherkin in Markdown (`.feature.md`), as
// cucumber reads them (its media type by the extension: `../feature/plan.ts`).

export const isFeatureFile = (file: string) => /\.feature(\.md)?$/.test(file);
