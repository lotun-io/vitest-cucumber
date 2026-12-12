// A run's options and outcome. Anywhere.
import type { AssembledTestCase } from "@cucumber/core";
import type { Query } from "./query.ts";

/** The options a run follows: of the plugin's configuration (main's, with cucumber's defaults), what the runtime reads. */
export interface RunOptions {
  strict: boolean;
  dryRun: boolean;
  worldParameters: unknown;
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
