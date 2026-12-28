// The one place a thrown value becomes a failure (`failureOf`): its error (cucumber's), its result's
// text and the value itself, all read at once, so whatever reports it later can't throw on it. A value
// that can't be turned into text (a getter that throws, a revoked proxy, an Error whose name is a
// Symbol) is the user's error instead, its cause what reading it threw. Anywhere.
import { inspect } from "@vitest/utils/display";
import type { CurrentDefinition } from "../../types/around.ts";
import type { RunFailure } from "../../types/query.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { formatSimpleError } from "./formatError.ts";

/** What failed: its error (cucumber's, for the message) with the real failure (the test's error is built from it). */
export interface FailedOutcome {
  error: Error | string;
  /** Its result's `message` and `exception`. */
  text: ReturnType<typeof formatSimpleError>;
  failure: RunFailure;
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
 * A thrown value as a result's error (cucumber's): an Error as it is, any other value its text.
 * `Error.isError` for another realm's (Node's own errors in Vitest's vm pools), `instanceof` for an
 * object made with `Object.create(Error.prototype)`.
 */
const errorOf = (thrown: unknown): Error | string =>
  thrown instanceof Error || Error.isError(thrown) ? thrown : textOf(thrown);

/** The failure of `value`, its error given: cucumber's own for what it isn't thrown as. */
export const failureWith = (
  error: Error | string,
  value: unknown,
): FailedOutcome => ({
  error,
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

/** `outcome`, its failure the run's cancel's. */
export const cancelledBy = (outcome: FailedOutcome): FailedOutcome => ({
  ...outcome,
  failure: { ...outcome.failure, cancelled: true },
});

/** `outcome`, its failure that of `definition`, where it isn't another's (a transformer's). */
export const failedBy = <Outcome extends FailedOutcome>(
  outcome: Outcome,
  definition: CurrentDefinition,
): Outcome => ({
  ...outcome,
  failure: { definition, ...outcome.failure },
});
