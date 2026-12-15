// A feature file of a stories file, for its docs page (`<Features />`): what main's features map
// writes (`../core/preset/featuresModule.ts`) and the page reads (`../worker/preview/features.ts`).
// Anywhere.

/** A feature file of a stories file: its path and its Gherkin. */
export interface FeatureSource {
  /** Its path, from the project's root (`src/Header.feature`). */
  uri: string;
  /** Its Gherkin, as written. */
  source: string;
  /**
   * Its highlights, as the page draws them: each one's offset in `source`, length and class
   * (`type.alias`: main's `core/stories/gherkinTokens.ts`).
   */
  spans: [offset: number, length: number, kind: string][];
}
