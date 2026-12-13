// A step's doc string as a `"@lotun/vitest-cucumber"` step gets it (its last argument's
// `docString`, next to its `dataTable`: `../conventions/vitestCucumber.ts`): a plain object, the
// text and its media type. A `"@cucumber/cucumber"` step's stays the text alone, as cucumber
// gives it. Anywhere.

export interface DocString {
  /** The text between the delimiters. */
  content: string;
  /** What's written after the opening delimiter (`"""json`: `json`), if anything. */
  mediaType: string | undefined;
}
