// A run's options and outcome, and a feature file's Gherkin: the runtime's part of the plugin's
// `src/types/feature.ts` and `src/types/platform.ts`, copied as they are. Anywhere.
import type { AssembledTestCase } from "@cucumber/core";
import type { GherkinDocument, Pickle, PickleTable } from "@cucumber/messages";
import type { Query } from "./query.ts";
import type { Convention } from "./supportCode.ts";

/** The options a run follows: of the plugin's configuration (main's, with cucumber's defaults), what the runtime reads. */
export interface RunOptions {
  strict: boolean;
  dryRun: boolean;
  worldParameters: unknown;
}

/**
 * The class a step's data table is made with, by its definition's convention (`new Class(table)`):
 * cucumber's own `DataTable` for `"@cucumber"` code, so `instanceof` holds with the class its code
 * imports. Each convention's default: the runtime's copy (`DataTable`).
 */
export type DataTables = Partial<
  Record<Convention, new (table: PickleTable) => unknown>
>;

/** A feature file's Gherkin document and pickles. */
export interface FeatureGherkin {
  document: GherkinDocument;
  pickles: Pickle[];
}

/**
 * A cucumber run's outcome: its success, and its messages (read into a `Query`), each failure's real
 * error on its message (`../runner/failures.ts`).
 */
export interface Run {
  success: boolean;
  query: Query;
}

/** A scenario's run (one attempt). */
export interface ScenarioRun extends Run {
  /** Whether cucumber would retry it (its worst status FAILED, attempts remaining). */
  willBeRetried: boolean;
  /** The test case it ran (a retry runs it again). */
  testCase: AssembledTestCase;
}
