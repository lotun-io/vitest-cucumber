// A feature file as main plans it and the worker runs it. Anywhere.
import type { GherkinDocument, Pickle } from "./@cucumber/messages.ts";
import type { JsonValue } from "./options.ts";

/** A feature file's Gherkin: its document and pickles, as cucumber parses it. */
export interface FeatureGherkin {
  document: GherkinDocument;
  pickles: Pickle[];
}

/** A Vitest suite of a feature's: the feature, a rule, an outline, on its Gherkin line. */
export interface FeatureSuite {
  name: string;
  /** Its keyword as written (`Rule`): its name where it has none, but the feature's (`""`). */
  keyword: string;
  line: number;
  column: number;
  children: (FeatureSuite | FeatureTest)[];
}

/** A Vitest test of a feature's: a scenario, or an outline's example, on its Gherkin line. */
export interface FeatureTest {
  name: string;
  /** A scenario's keyword as written, an example's its language's `Example`: its name where it has none. */
  keyword: string;
  line: number;
  column: number;
  tags: string[];
}

/** The options a feature's run follows (of the plugin's, set). */
export interface RunOptions {
  dryRun: boolean;
  strict: boolean;
  worldParameters: { [key: string]: JsonValue };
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
