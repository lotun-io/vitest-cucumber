// A run's options and outcome, and how a host runs the run hooks (`RunHooks`). Anywhere.
import type { AssembledTestCase } from "@cucumber/core";
import type { Around } from "./around.ts";
import type { Query } from "./query.ts";
import type { RunHook } from "./supportCode.ts";

/** The options a run follows: of the plugin's configuration (main's, with cucumber's defaults), what the runtime reads. */
export interface RunOptions {
  strict: boolean;
  dryRun: boolean;
  worldParameters: unknown;
}

/**
 * A cucumber run's outcome: its success, and its messages (read into a `Query`), each failure's real
 * error on the query's record of its result (`Finished["failures"]`, `Query["testRunFailures"]`).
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

/** What a host gives a run of the BeforeAll or AfterAll hooks besides which ones run. */
export interface RunHooksOptions {
  /** Runs each hook's code inside the host's own (`./around.ts`). */
  aroundRunHook?: Around<RunHook>;
}

/**
 * `Runtime["beforeAll"]`, `["afterAll"]`: runs the hooks `predicate` takes (default: every one),
 * with the options; or every one, with the options.
 */
export interface RunHooks {
  (
    predicate?: (hook: RunHook) => boolean,
    options?: RunHooksOptions,
  ): Promise<Run>;
  (options: RunHooksOptions): Promise<Run>;
}
