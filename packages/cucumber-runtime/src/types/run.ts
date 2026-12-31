// A run's options and outcome, and how a host runs the run hooks (`RunHooksOptions`). Anywhere.
import type { TestCase } from "../runner/scenario/testCase.ts";
import type {
  Around,
  CurrentDefinition,
  RunHookInfo,
  ScenarioInfo,
} from "./around.ts";
import type { Query, RunFailure } from "./query.ts";

/** The options a run follows, of cucumber's configuration what the runtime reads (`defaultRunOptions`: cucumber's defaults). */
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
  testCase: TestCase | undefined;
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
 * Called just before each function of the support code's starts: what runs, its limit in milliseconds
 * (`undefined`: none; what's left of the scenario's time, where it shares that) and its signal, aborted
 * if its limit or the run's cancel stops it: its `reason` the timeout (a `RuntimeError` of kind
 * `"timeout"`, whose `definition` is the one given here) or the cancel's. A listener added here hears of
 * it before any of the code's own. Not awaited, the code starts right after it: what has to wait is an
 * `around`'s.
 */
export type BeforeDefinitionStart = (start: {
  definition: CurrentDefinition;
  timeout: number | undefined;
  signal: AbortSignal;
}) => void;

/**
 * Called as a function that `beforeDefinitionStart` was told of failed (`definition`, the same object),
 * before that's reported: what it threw, an Error always (as `InvocationResult`'s `errors`), or its
 * timeout (a `RuntimeError` of kind `"timeout"`). Never for what stopped it (a skip, a pending, a cancel)
 * or what it threw then. Awaited, however long it takes: a timeout's signal aborts, and the run goes on,
 * once it settles. What it returns says nothing (`TransformError` gives another error); one that fails
 * changes nothing.
 */
export type BeforeFailure = (failed: {
  definition: CurrentDefinition;
  error: Error;
}) => void | Promise<void>;

/**
 * Gives the error to report for `error`, another or the same one: an Error always, as `BeforeFailure`'s
 * (the same one back, what was thrown is reported as it was, no Error too). Asked for each a function of
 * the support code's failed with, what stopped it, and what it threw then (`stopped`:
 * `RunFailure["stopped"]`; it stays so, whatever is given). A failure's after `beforeFailure`; a skip's or a
 * pending's as `scenario.skip()` or `scenario.pending()` is called, which throws what's given, so one called
 * too late too, which no result has. So it isn't awaited. One that throws changes nothing.
 */
export type TransformError = (failed: {
  definition: CurrentDefinition;
  error: Error;
  /** What was really thrown: `error` itself, or what that's an Error of (`RunFailure["value"]`). */
  value: unknown;
  stopped?: RunFailure["stopped"];
}) => Error;

/** What a host may give every run (`beforeAll`, `runScenario`, `afterAll`). */
export interface RunControl {
  /** This run's limits, each over the settings' (`Settings["timeouts"]`): one of `undefined` is theirs, `0` none. */
  timeouts?: Timeouts | undefined;
  beforeDefinitionStart?: BeforeDefinitionStart | undefined;
  beforeFailure?: BeforeFailure | undefined;
  transformError?: TransformError | undefined;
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
  around?: Around<RunHookInfo> | undefined;
}
