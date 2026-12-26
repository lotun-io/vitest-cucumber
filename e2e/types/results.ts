// What a case's run gives, as the harness reads it (`../features/support/`) and the checks do
// (`../utils/expect/`): Vitest's results, a Storybook preview's, a run's from Storybook's UI. Types
// only, plain data.

/** A test's result. */
export interface TestResult {
  state: string;
  /** Its errors' messages, without colors. */
  errors: string[];
  /** Its line in its file (the plugin's: a scenario's, an example's). */
  line: number | undefined;
  tags: readonly string[];
  /** A skipped test's note (`ctx.skip(note)`), if it has one. */
  note: string | undefined;
}

/** A test file's result: its own errors (one that couldn't run: a parse error, …). */
export interface FileResult {
  state: string;
  /** Its errors' messages, without colors. */
  errors: string[];
}

/** What a project's run gives: its tests' and files' results, what Vitest printed (no colors). */
export interface Run {
  /** The project's folder (what the run wrote: `../utils/expect/written.ts`). */
  dir: string;
  tests: Map<string, TestResult>;
  files: Map<string, FileResult>;
  output: string;
}

/** A story's result in the built preview. */
export interface StoryResult {
  /**
   * `failed` if the preview reported an error, `missing` if its module failed to load, `timed out`
   * if it never finished.
   */
  status: "passed" | "failed" | "missing" | "timed out";
  /** Its tags in the build's index (`dev`: in the sidebar; `test`: a story test). */
  tags: string[];
  /** Its top-level steps, in order, each `✓`, `✗` (or the instrumenter's state) and its label. */
  steps: string[];
  /**
   * The errors the preview reported, their messages, in order; a missing or timed-out story's, the
   * page's `console.error`s as it was read (each its first line: an error's own, its stack left out).
   */
  errors: string[];
  /**
   * Its console from its selection to its being left (its After hooks): a group `▼ <label>`, what's in it two spaces deeper;
   * an error its header (`Name: <first line>`), each cause's under it (`Caused by: …`).
   */
  console: string[];
}

/** A docs page's features. */
export interface DocsResult {
  /** Their heading's text, `undefined` without one. */
  heading: string | undefined;
  /** Each feature's Gherkin as drawn, its highlights `{<class>:<text>}`, in the page's order. */
  features: string[];
  /** Whether the page loaded again since it was opened or last read. */
  reloaded: boolean;
}

/** The story kept open, as read in its page. */
export interface OpenStoryResult {
  id: string;
  /** Its last play in the page; its `console` all the page's since it was opened or last read. */
  story: StoryResult;
  /** Whether the page loaded again since it was opened or last read. */
  reloaded: boolean;
  /** How many times the story was played since the page was opened or last read. */
  plays: number;
}

/**
 * What a preview gives (a build's, a dev server's): its feature stories' results by story id, what
 * Storybook printed.
 */
export interface PreviewRun {
  dir: string;
  stories: Map<string, StoryResult>;
  /** Its docs pages' features (`<Features />`), by docs entry id (`../features/support/storybookDocs.ts`). */
  docs: Map<string, DocsResult>;
  /** The story kept open for the case, if it has one (`storybook dev`: `../features/support/storybookOpenStory.ts`). */
  openStory?: OpenStoryResult;
  output: string;
}

/** A story's result as Storybook's UI gets it. */
export interface StoryRunResult {
  /** `passed`, `failed`, or Storybook's own word for another. */
  status: string;
  /** Its error, as shown there (no colors); empty if it has none. */
  error: string;
}
