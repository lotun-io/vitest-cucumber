// A step's or a hook's code run, with its result as cucumber has it (its step runner's, 13.3.0's
// `lib/runtime/step_runner.ts`): its arguments made, its code called inside its limit
// (`./userCode.ts`), in its scope, all inside the host's `around` (`./around.ts`). Anywhere.
import { type TestStepResult, TestStepResultStatus } from "@cucumber/messages";
import type { Around, CurrentDefinition } from "../../types/around.ts";
import type { CodeCall } from "../../types/convention.ts";
import type { RunFailure } from "../../types/query.ts";
import type { Definition } from "../../types/supportCode.ts";
import { type Clock, noDuration } from "../results/clock.ts";
import { formatSimpleError } from "../results/formatError.ts";
import { runAround } from "./around.ts";
import {
  abortedOutcome,
  errorOf,
  failed,
  type FailedOutcome,
  type FunctionLimit,
  type RunBounds,
  runUserCode,
  type UserCodeOutcome,
} from "./userCode.ts";

/**
 * How a definition's code is called, given its signal, or why it can't be (a parameter type's
 * transformer failed).
 */
export type Prepared =
  | { call: (signal: AbortSignal) => CodeCall & { invalid?: string } }
  | FailedOutcome;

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
}

/** A definition run: its result, and, failed, its error (cucumber's) with the real failure. */
export type DefinitionOutcome =
  | { result: TestStepResult; failure?: undefined }
  | {
      result: TestStepResult;
      error: Error | string;
      failure: RunFailure;
    };

/** The result of a definition that doesn't run. */
export const skippedResult = (): TestStepResult => ({
  duration: noDuration(),
  status: TestStepResultStatus.SKIPPED,
});

/** A definition's failed outcome, after its code ran for `duration` (none: it didn't). */
export const failedDefinition = (
  { error, failure }: FailedOutcome,
  duration = noDuration(),
) => ({
  result: {
    duration,
    status: TestStepResultStatus.FAILED,
    ...formatSimpleError(error),
  },
  error,
  failure,
});

/** Makes a definition's call, then calls its code: what it did. */
const callCode = async <Info extends CurrentDefinition>({
  definition: { code, rules },
  info,
  prepare,
  limitOf,
  bounds,
}: DefinitionCall<Info>): Promise<UserCodeOutcome> => {
  // Cancelled: not even its arguments made (a parameter type's transformer is user code too).
  const aborted = abortedOutcome(bounds.signal);
  if (aborted) {
    return aborted;
  }
  let prepared: Prepared;
  try {
    prepared = await prepare();
  } catch (thrown) {
    return { error: errorOf(thrown), failure: { value: thrown } };
  }
  if (!("call" in prepared)) {
    return prepared;
  }
  return runUserCode({
    fn: code,
    call: prepared.call,
    definition: info,
    limitOf,
    bounds,
    callback: rules.callback,
  });
};

/** What a definition's code returned, as its result's status. */
const statusOf = (returned: unknown) =>
  returned === "skipped"
    ? TestStepResultStatus.SKIPPED
    : returned === "pending"
      ? TestStepResultStatus.PENDING
      : TestStepResultStatus.PASSED;

/** Runs a definition: its result, and its error if it failed. */
export const runDefinition = async <Info extends CurrentDefinition>(
  definitionCall: DefinitionCall<Info>,
): Promise<DefinitionOutcome> => {
  const { info, bounds, clock, inScope, around } = definitionCall;
  /** Failed: by the function that did, where it's another (a transformer), else by this one. */
  const failedWith = (
    outcome: FailedOutcome,
    duration?: TestStepResult["duration"],
  ) =>
    failedDefinition(
      { ...outcome, failure: { definition: info, ...outcome.failure } },
      duration,
    );
  const run = async (): Promise<DefinitionOutcome> => {
    const stop = clock.startStopwatch();
    const outcome = await callCode(definitionCall);
    const duration = stop();
    return outcome.failure
      ? failedWith(outcome, duration)
      : { result: { duration, status: statusOf(outcome.result) } };
  };
  return runAround(
    { around, info },
    () => inScope(run),
    // The host's failure: the code's duration, if it ran.
    (value, ran) => failedWith(failed(value), ran?.result.duration),
    bounds.signal,
  );
};
