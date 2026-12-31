// An error of a function of the support code's as the host gives it (`TransformError`,
// `../../types/run.ts`): the one place it's asked. Two ask: a failure as it's known (`./userCode.ts`,
// `./definition.ts`), and `scenario.skip()` or `scenario.pending()` at its call, which throws what's
// given (`./scenarioControls.ts`; so not asked again as that ends its code). It's given an Error always
// (`FailedOutcome`'s `asError`): the same one back leaves the failure as it was, its thrown value too.
// Anywhere.
import type { CurrentDefinition } from "../../types/around.ts";
import type { RunFailure } from "../../types/query.ts";
import type { TransformError } from "../../types/run.ts";
import {
  type FailedOutcome,
  failureOf,
  type FunctionFailure,
  stoppedOutcome,
} from "../results/failure.ts";

/** Whose error it is, and who's asked. */
export interface ErrorOwner {
  definition: CurrentDefinition;
  transformError: TransformError | undefined;
}

/** One failure: a stopped code's own and its `later` are asked about each. */
type Failed = Omit<FailedOutcome, "later">;

/** What the host is asked about: the error, what was really thrown, and whether it stopped its code. */
interface ThrownError {
  error: Error;
  value: unknown;
  stopped?: RunFailure["stopped"];
}

/**
 * The host's `transformError`, not asked again about an error it gave (`given`, a runtime's): one thrown at
 * a call to `scenario.skip()` may come back as another function's failure, or after a cancel.
 */
export const askedOnce = (
  transformError: TransformError | undefined,
  given: WeakSet<Error>,
): TransformError | undefined =>
  transformError &&
  ((failed) => {
    const { error } = failed;
    if (given.has(error)) {
      return error;
    }
    const other = transformError(failed);
    if (other !== error) {
      given.add(other);
    }
    return other;
  });

/**
 * `error` as the host gives it: itself without a `transformError`, and if that throws (what went wrong
 * isn't lost to a mistake of the host's).
 */
export const transformedError = (
  { error, value, stopped }: ThrownError,
  { definition, transformError }: ErrorOwner,
): Error => {
  if (!transformError) {
    return error;
  }
  try {
    return transformError({
      definition,
      error,
      value,
      ...(stopped && { stopped }),
    });
  } catch {
    return error;
  }
};

/** `failed` with the host's error, still stopped if it was. */
const given = (failed: Failed, owner: ErrorOwner): Failed => {
  const {
    asError,
    failure: { value, stopped },
  } = failed;
  const error = transformedError({ error: asError, value, stopped }, owner);
  return error === asError ? failed : stoppedOutcome(failureOf(error), stopped);
};

/** `failed` (and its `later`) as the failure of `owner`'s function: named, its error the host's. */
export const failedBy = (
  { later, ...failed }: FailedOutcome,
  owner: ErrorOwner,
): FunctionFailure => {
  const { stopped } = failed.failure;
  const named = (outcome: Failed) => ({
    ...outcome,
    failure: { ...outcome.failure, definition: owner.definition },
  });
  return {
    // A skip's or a pending's was asked at its call.
    ...named(
      stopped === "skipped" || stopped === "pending"
        ? failed
        : given(failed, owner),
    ),
    ...(later && { later: named(given(later, owner)) }),
  };
};
