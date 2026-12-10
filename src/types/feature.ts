// A feature file as main plans it and the worker runs it. Anywhere.
import type { GherkinDocument, Pickle } from "@cucumber/messages";
import type { JsonValue } from "./options.ts";

/** A feature file's Gherkin: its document and pickles, as cucumber parses it. */
export interface FeatureGherkin {
  document: GherkinDocument;
  pickles: Pickle[];
}

/** A Vitest suite of a feature's: the feature, a rule, an outline, on its Gherkin line. */
export interface FeatureSuite {
  name: string;
  line: number;
  column: number;
  children: (FeatureSuite | FeatureTest)[];
}

/** A Vitest test of a feature's: a scenario, or an outline's example, on its Gherkin line. */
export interface FeatureTest {
  name: string;
  line: number;
  column: number;
  tags: string[];
}

/** The options a feature's run follows (of the plugin's, set). */
export interface RunOptions {
  dryRun: boolean;
  strict: boolean;
  worldParameters: { [key: string]: JsonValue };
  /**
   * Support code written for other libraries, run as theirs: node mode's, as main read it from the
   * support files' `defineSupport` calls (`src/core/support/compatibility.ts`); none in a host that
   * runs no cucumber code (browser mode's page, Storybook's).
   */
  compatibility?: readonly "@cucumber/cucumber"[];
}

/** What a feature module gives the worker: the feature file, its Gherkin, the run's options. */
export interface Feature {
  /** The project's root (cucumber's `cwd`). */
  cwd: string;
  /** The feature file, from the root, with `/`. */
  uri: string;
  gherkin: FeatureGherkin;
  options: RunOptions;
}
