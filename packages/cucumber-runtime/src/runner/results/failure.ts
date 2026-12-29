// The one place a thrown value becomes a failure (`failureOf`): its error (cucumber's: text, for what
// isn't one), the same as an Error always (our hooks'), its result's text and the value itself, all
// read at once, so whatever reports it later can't throw on it. A value that can't be turned into text
// (a getter that throws, a revoked proxy, an Error whose name is a Symbol) is the user's error
// instead, its cause what reading it threw. Anywhere.
import { inspect } from "@vitest/utils/display";
import type { CurrentDefinition } from "../../types/around.ts";
import type { RunFailure } from "../../types/query.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { formatSimpleError } from "./formatError.ts";

/** What failed: its error (cucumber's, for the message) with the real failure (the test's error is built from it). */
export interface FailedOutcome {
  error: Error | string;
  /**
   * An Error always, what a hook's `result.errors` has: for what isn't one, `Thrown value: ` and its text,
   * the value its cause; for a cancel, `scenario cancelled`, its reason the cause.
   */
  asError: Error;
  /** Its result's `message` and `exception`. */
  text: Partial<ReturnType<typeof formatSimpleError>>;
  failure: RunFailure;
  /** What code that was stopped threw then, this what stopped it: stopped too. */
  later?: FailedOutcome;
}

/**
 * A thrown value that isn't an error, as its text: cucumber's `util.format` (a string as it is, any
 * other value as `util.inspect` shows it, `null` and `undefined` too), anywhere (`inspect`, Vitest's,
 * on `@vitest/pretty-format`). Unlike `String`, it takes an object without a prototype, or whose
 * `toString` throws.
 */
const textOf = (thrown: unknown) =>
  typeof thrown === "string" ? thrown : inspect(thrown);

/**
 * Whether `value` is an Error: `Error.isError` for another realm's (Node's own errors in Vitest's vm
 * pools), `instanceof` for an object made with `Object.create(Error.prototype)`.
 */
const isError = (value: unknown): value is Error =>
  value instanceof Error || Error.isError(value);

/** A thrown value as a result's error (cucumber's): an Error as it is, any other value its text. */
const errorOf = (thrown: unknown): Error | string =>
  isError(thrown) ? thrown : textOf(thrown);

/**
 * `value` as an Error: itself, or one that says it was thrown, with its `text` (its stack that line:
 * ours says nothing of it).
 */
const asErrorOf = (text: string, value: unknown): Error => {
  if (isError(value)) {
    return value;
  }
  const error = new Error(`Thrown value: ${text}`, { cause: value });
  error.stack = String(error);
  return error;
};

/** The failure of `value`, its error given: cucumber's own for what it isn't thrown as. */
export const failureWith = (
  error: Error | string,
  value: unknown,
): FailedOutcome => ({
  error,
  asError: typeof error === "string" ? asErrorOf(error, value) : error,
  text: formatSimpleError(error),
  failure: { value },
});

/** The failure of a thrown value (this file's header). */
export const failureOf = (thrown: unknown): FailedOutcome => {
  try {
    return failureWith(errorOf(thrown), thrown);
  } catch (cause) {
    const error = new RuntimeError(
      "the thrown value can't be turned into text",
      { kind: "user", cause },
    );
    return failureWith(error, error);
  }
};

/** The failure of what a promise rejects with, or a callback is given: cucumber's error without a reason. */
export const rejectionOf = (reason: unknown): FailedOutcome =>
  reason === undefined || reason === null
    ? failureWith(new Error("Promise rejected without a reason"), reason)
    : failureOf(reason);

/** `outcome`, of code stopped (`stopped`) before it. */
export const stoppedOutcome = (
  outcome: FailedOutcome,
  stopped: RunFailure["stopped"],
): FailedOutcome => ({
  ...outcome,
  failure: { ...outcome.failure, ...(stopped && { stopped }) },
});

/** A cancel's, for its `reason`: `scenario cancelled` to a hook (its stack that line: ours says nothing of it). */
export const cancelledOutcome = (reason: unknown): FailedOutcome => {
  const asError = new Error("scenario cancelled", { cause: reason });
  asError.stack = String(asError);
  return { ...stoppedOutcome(rejectionOf(reason), "cancelled"), asError };
};

/** The first of `outcomes` that failed (the others were stopped before they could). */
export const firstFailed = (outcomes: readonly FailedOutcome[]) =>
  outcomes.find(({ failure }) => !failure.stopped);

/** `outcome`, its failure (and its later one) that of `definition`, where it isn't another's (a transformer's). */
export const failedBy = (
  { later, ...outcome }: FailedOutcome,
  definition: CurrentDefinition,
): FailedOutcome => ({
  ...outcome,
  failure: { definition, ...outcome.failure },
  ...(later && { later: failedBy(later, definition) }),
});

/** What a function threw, in order: what failed or stopped it, then what it threw once stopped. */
export const failuresOf = (outcome: FailedOutcome): FailedOutcome[] =>
  outcome.later ? [outcome, outcome.later] : [outcome];
