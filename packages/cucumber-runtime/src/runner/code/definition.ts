// A step's or a hook's code run, with its result as cucumber has it (its step runner's, 13.3.0's
// `lib/runtime/step_runner.ts`): its arguments made, its code called inside its limit
// (`./userCode.ts`), in its scope, all inside the host's `around` (`./around.ts`). Skipped or pending, by
// what its code said (`./scenarioControls.ts`) or, in a convention that has it so, returned. Anywhere.
import { type TestStepResult, TestStepResultStatus } from "@cucumber/messages";
import type { Around, CurrentDefinition } from "../../types/around.ts";
import type { CodeCall } from "../../types/convention.ts";
import type { Definition } from "../../types/supportCode.ts";
import { type Clock, noDuration } from "../results/clock.ts";
import {
  cancelledOutcome,
  failedBy,
  type FailedOutcome,
  failureOf,
  failuresOf,
  firstFailed,
  rejectionOf,
} from "../results/failure.ts";
import { runAround } from "./around.ts";
import type { ScenarioControls } from "./scenarioControls.ts";
import { transformedOutcome } from "./transformedError.ts";
import {
  abortedOutcome,
  type FunctionLimit,
  type RunBounds,
  runUserCode,
} from "./userCode.ts";

/**
 * How a definition's code is called, given its signal, or why it can't be: the failure of each
 * parameter type's transformer that failed.
 */
export type Prepared =
  | { call: (signal: AbortSignal) => CodeCall & { invalid?: string } }
  | FailedOutcome[];

export interface DefinitionCall<Info extends CurrentDefinition> {
  definition: Definition;
  /** What it is, as the host hears of it. */
  info: Info;
  /** Makes its call: its arguments may be user code too. */
  prepare: () => Prepared | Promise<Prepared>;
  /** Its limit, asked once its arguments are made, as it starts. */
  limitOf: () => FunctionLimit;
  bounds: RunBounds;
  clock: Clock;
  /** Runs it in the scope its code reads (`../../environment/scope.ts`): its World's, its context's. */
  inScope: <T>(run: () => Promise<T>) => Promise<T>;
  around: Around<Info> | undefined;
  /** What its code may end its scenario with, for this call (none: a BeforeAll or AfterAll hook's). */
  controls?: ScenarioControls;
}

/**
 * A definition run: its result, and what failed or stopped it, in order (none: it did neither; several:
 * a step's transformers, or what stopped its code and what that threw then). The result's text is the
 * first failure's, else the first one's.
 */
export interface DefinitionOutcome {
  result: TestStepResult;
  failures: readonly FailedOutcome[];
}

/** The result of a definition that doesn't run. */
export const skippedResult = (): TestStepResult => ({
  duration: noDuration(),
  status: TestStepResultStatus.SKIPPED,
});

/** The result of a definition that was stopped: it didn't fail. */
const stoppedStatuses = {
  skipped: TestStepResultStatus.SKIPPED,
  pending: TestStepResultStatus.PENDING,
  cancelled: TestStepResultStatus.SKIPPED,
};

/**
 * A definition's outcome, failed or stopped by `failures`, after its code ran for `duration` (none: it
 * didn't).
 */
export const failedDefinition = (
  failures: readonly FailedOutcome[],
  duration = noDuration(),
): DefinitionOutcome => {
  const first = firstFailed(failures) ?? failures[0];
  const stopped = first?.failure.stopped;
  return {
    result: {
      duration,
      status: stopped ? stoppedStatuses[stopped] : TestStepResultStatus.FAILED,
      ...first?.text,
    },
    failures,
  };
};

/** How a definition's code ended, or what failed or stopped it. */
type CodeOutcome =
  { status: TestStepResultStatus } | { failures: FailedOutcome[] };

/** What a definition's code returned, as its result's status (cucumber's). */
const statusOf = (returned: unknown) =>
  returned === "skipped"
    ? TestStepResultStatus.SKIPPED
    : returned === "pending"
      ? TestStepResultStatus.PENDING
      : TestStepResultStatus.PASSED;

/** Makes a definition's call, then calls its code (`onEnd` as that's over): what it did. */
const callCode = async <Info extends CurrentDefinition>(
  {
    definition: { code, rules },
    info,
    prepare,
    limitOf,
    bounds,
    controls,
  }: DefinitionCall<Info>,
  onEnd: () => void,
): Promise<CodeOutcome> => {
  // Cancelled: not even its arguments made (a parameter type's transformer is user code too).
  const owner = { definition: info, transformError: bounds.transformError };
  const aborted = abortedOutcome(bounds.signal);
  if (aborted) {
    return { failures: [transformedOutcome(aborted, owner)] };
  }
  let prepared: Prepared;
  try {
    prepared = await prepare();
  } catch (thrown) {
    return { failures: [transformedOutcome(failureOf(thrown), owner)] };
  }
  if (Array.isArray(prepared)) {
    return { failures: prepared };
  }
  const outcome = await runUserCode({
    fn: code,
    call: prepared.call,
    definition: info,
    limitOf,
    bounds,
    onEnd,
    callback: rules.callback,
    said: controls?.said,
  });
  controls?.end();
  if (outcome.failure) {
    return { failures: failuresOf(outcome) };
  }
  return {
    status: rules.returnsStatus
      ? statusOf(outcome.result)
      : TestStepResultStatus.PASSED,
  };
};

/** Runs a definition: its result, and what failed or stopped it. */
export const runDefinition = async <Info extends CurrentDefinition>(
  definitionCall: DefinitionCall<Info>,
): Promise<DefinitionOutcome> => {
  const { info, bounds, clock, inScope, around } = definitionCall;
  const { signal } = bounds;
  /** Failed: by the function that did, where it's another (a transformer), else by this one. */
  const failedWith = (
    failures: readonly FailedOutcome[],
    duration?: TestStepResult["duration"],
  ) =>
    failedDefinition(
      failures.map((failed) => failedBy(failed, info)),
      duration,
    );
  const run = async (): Promise<DefinitionOutcome> => {
    const stop = clock.startStopwatch();
    /** Its duration as its code ended: the host's `beforeFailure` isn't in it. */
    let took: TestStepResult["duration"] | undefined;
    const outcome = await callCode(definitionCall, () => {
      took = stop();
    });
    const duration = took ?? stop();
    if ("failures" in outcome) {
      return failedWith(outcome.failures, duration);
    }
    return { result: { duration, status: outcome.status }, failures: [] };
  };
  return runAround(
    { around, info },
    () => inScope(run),
    // The host's failure: after what stopped the code, and with its duration, if it ran.
    (value, ran) =>
      failedWith(
        [
          ...(ran?.failures ?? []),
          transformedOutcome(
            signal?.aborted && value === signal.reason
              ? cancelledOutcome(value)
              : rejectionOf(value),
            { definition: info, transformError: bounds.transformError },
          ),
        ],
        ran?.result.duration,
      ),
    signal,
  );
};
