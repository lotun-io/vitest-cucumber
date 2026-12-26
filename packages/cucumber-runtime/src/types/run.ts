// A run's options and outcome, and how a host runs the run hooks (`RunHooks`). Anywhere.
import type { AssembledTestCase } from "@cucumber/core";
import type { RuntimeError } from "../utils/errors.ts";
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
  /** The test case it ran (a retry runs it again). */
  testCase: AssembledTestCase;
}

/**
 * A run's limits, in milliseconds: none without one, or negative (`0`: at once, cucumber's). A
 * function's own timeout replaces its kind's; one with no limit either way shares `scenario`, inside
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
 * Whether what a timed out function's code throws as it's told to stop is why it timed out: its
 * failure then, in place of the timeout.
 */
export type TimeoutCause = (thrown: unknown) => boolean;

/**
 * Called as each function of the support code's starts: what runs, its limit in milliseconds
 * (`undefined`: none; what's left of the scenario's time, where it shares that) and its signal, aborted
 * if its limit or the run's cancel stops it.
 */
export type BeforeDefinition = (start: {
  definition: CurrentDefinition;
  timeout: number | undefined;
  signal: AbortSignal;
}) => void;

/**
 * Called as a function's limit passes, before its signal aborts: its timeout, whose `timeout.definition` is
 * the one `BeforeDefinition` was given (a step's transformers run at once).
 */
export type OnTimeout = (
  error: RuntimeError<"timeout">,
) => TimeoutCause | undefined;

/** What a host may give every run (`beforeAll`, `runScenario`, `afterAll`). */
export interface RunControl {
  /** This run's limits, each over the settings' (`Settings["timeouts"]`). */
  timeouts?: Timeouts | undefined;
  beforeDefinition?: BeforeDefinition | undefined;
  onTimeout?: OnTimeout | undefined;
}

/** What a host may give a scenario's run besides. */
export interface ScenarioControl extends RunControl {
  /**
   * Cancels the scenario: what's running is told to stop (its own signal aborted) and has half a
   * second to end, the next to run fails with the reason if it didn't, its code not called, and the
   * rest is skipped. The AfterStep and After hooks still run, never told of it.
   */
  signal?: AbortSignal | undefined;
  /** Runs each step's and hook's code inside the host's own (`./around.ts`). */
  around?: Around<ScenarioInfo> | undefined;
  /**
   * Called once, as the scenario's steps ended, with its run so far (its outcome but for the After
   * hooks): the After hooks run once what it gives back settled, however long after. If it fails, the
   * run does, and they don't run.
   */
  stepsEnded?: ((run: Run) => Promise<void> | void) | undefined;
}

/** What a host gives a run of the BeforeAll or AfterAll hooks besides which ones run. */
export interface RunHooksOptions extends RunControl {
  /**
   * Cancels the BeforeAll hooks (and the context's makers), as a scenario's does it
   * (`ScenarioControl["signal"]`): what's running is told to stop, the rest is skipped. The AfterAll
   * hooks clean up: they run whatever it says, never told of it.
   */
  signal?: AbortSignal | undefined;
  /** Runs each hook's code inside the host's own (`./around.ts`). */
  around?: Around<RunHookInfo>;
}

/**
 * `Runtime["beforeAll"]`, `["afterAll"]`: runs the hooks `predicate` takes (default: every one),
 * with the options; or every one, with the options.
 */
export interface RunHooks {
  (
    predicate?: (hook: RunHookInfo) => boolean,
    options?: RunHooksOptions,
  ): Promise<Run>;
  (options: RunHooksOptions): Promise<Run>;
}
