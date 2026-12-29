// A run's options and outcome, and how a host runs the run hooks (`RunHooksOptions`). Anywhere.
import type { AssembledTestCase } from "@cucumber/core";
import type {
  Around,
  CurrentDefinition,
  RunHookInfo,
  ScenarioInfo,
} from "./around.ts";
import type { Query } from "./query.ts";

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
  /** The test case it ran (a retry runs it again); none if it couldn't be planned. */
  testCase: AssembledTestCase | undefined;
}

/**
 * A run's limits, in milliseconds: none without one, or `0`, as Vitest's. A function's own timeout replaces its kind's; one with no limit either way shares `scenario`, inside
 * a scenario. What runs out of its limit fails as if it threw (a `RuntimeError` of kind `"timeout"`), and the run goes on.
 */
export interface Timeouts {
  /**
   * Each scenario's hook's (Before, After, BeforeStep, AfterStep), each World's maker's and each
   * parameter type's transformer's.
   */
  hook?: number | undefined;
  /** Each After hook's, in place of `hook`. */
  afterHook?: number | undefined;
  /** Each global hook's (BeforeAll, AfterAll) and each context's maker's. */
  globalHook?: number | undefined;
  /** Each step's. */
  step?: number | undefined;
  /**
   * What a scenario's functions with no limit of their own have together: spent by their code alone
   * (what has a limit, and the host's arounds, aren't counted). The After hooks among them have a
   * fresh one between them.
   */
  scenario?: number | undefined;
}

/**
 * Called as each function of the support code's starts: what runs, its limit in milliseconds
 * (`undefined`: none; what's left of the scenario's time, where it shares that) and its signal, aborted
 * if its limit or the run's cancel stops it: its `reason` the timeout (a `RuntimeError` of kind
 * `"timeout"`, whose `definition` is the one given here) or the cancel's. A listener added here hears of
 * it before any of the code's own. Not awaited, the code starts right after it: what has to wait is an
 * `around`'s.
 */
export type OnDefinitionStart = (start: {
  definition: CurrentDefinition;
  timeout: number | undefined;
  signal: AbortSignal;
}) => void;

/**
 * Called as a function that `onDefinitionStart` was told of fails (`definition`, the same object), with
 * what it failed with: what it threw, its timeout (a `RuntimeError` of kind `"timeout"`), the cancel's
 * reason; one it stopped, then with what its code threw after that. Never with a skip or a pending: no
 * error. Gives the error to report, `error` or another; it may take its time: a timeout's signal aborts,
 * and the run goes on, once it settles. What was stopped stays so, whatever it gives
 * (`RunFailure["stopped"]`).
 */
export type BeforeError = (failed: {
  definition: CurrentDefinition;
  error: unknown;
}) => unknown;

/** What a host may give every run (`beforeAll`, `runScenario`, `afterAll`). */
export interface RunControl {
  /** This run's limits, each over the settings' (`Settings["timeouts"]`): one of `undefined` is theirs, `0` none. */
  timeouts?: Timeouts | undefined;
  onDefinitionStart?: OnDefinitionStart | undefined;
  beforeError?: BeforeError | undefined;
}

/** What a host may give a scenario's run besides. */
export interface ScenarioControl extends RunControl {
  /**
   * Cancels the scenario: what's running is told to stop (its own signal aborted) and waited for, within
   * its limit. However it ends, it's skipped, with the reason (`RunFailure["stopped"]`), then its own error
   * or its timeout (nothing running: the next to run is, its code not called). The rest is skipped. The
   * AfterStep and After hooks still run, never told of it.
   */
  signal?: AbortSignal | undefined;
  /** Runs each step's and hook's code inside the host's own (`./around.ts`). */
  around?: Around<ScenarioInfo> | undefined;
}

/** What a host may give a run of the BeforeAll or AfterAll hooks (`Runtime["beforeAll"]`, `["afterAll"]`). */
export interface RunHooksOptions extends RunControl {
  /** Which of them run. Default: every one. */
  filter?: ((hook: RunHookInfo) => boolean) | undefined;
  /**
   * Cancels the BeforeAll hooks (and the context's makers), as a scenario's does it
   * (`ScenarioControl["signal"]`): what's running is told to stop, the rest is skipped. The AfterAll
   * hooks clean up: they run whatever it says, never told of it.
   */
  signal?: AbortSignal | undefined;
  /** Runs each hook's code inside the host's own (`./around.ts`). */
  around?: Around<RunHookInfo>;
}
