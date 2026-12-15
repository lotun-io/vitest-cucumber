// Runs a step's or hook's code as cucumber's user code runner does (a port of 13.3.0's
// `lib/user_code_runner.ts`).
//
// - How it's called: a function that takes one more argument than it's given gets a callback (any
//   value but `null` or `undefined` is its error), unless `callback` is off (a
//   `"@lotun/vitest-cucumber"` definition's: no callback form); one that returns a promise is
//   awaited; both is cucumber's error; anything else is its result as it is.
// - What stops an async one: it's waited for until it ends or is stopped, whichever comes first:
//   by an uncaught error while it runs (the environment's: `RuntimeEnvironment["uncaught"]`), its
//   timeout (`timeout` < 0: none; on the runtime's timers, cucumber's message), or its run's abort
//   (`signal`: its `reason`). Stopped, it fails at once, its code left running (as after
//   cucumber's timeout: nothing can stop it), and what it listened to removed (as cucumber
//   unregisters its uncaught error handler once its race, timeout included, settles), so a late
//   error of its code is the host's. An aborted run calls no more code (the call fails with the
//   reason, its code not called).
// - Its result: a thrown non-Error becomes its text (`error`, for cucumber's message: `textOf`, as
//   cucumber's `util.format`); `failure` is the real failure, which the test's error is built
//   from: the value the code itself threw, rejected with, passed its callback or threw uncaught,
//   the abort's reason, or cucumber's own error (both interfaces, a timeout).
// Anywhere.
import { inspect } from "@vitest/utils/display";
import type { Timers, Uncaught } from "../types/runtimeEnvironment.ts";

/**
 * A thrown value that isn't an error, as its text: cucumber's `util.format` (a string as it is, any
 * other value as `util.inspect` shows it), anywhere (`inspect`, Vitest's, on `@vitest/pretty-format`).
 * Never throws, unlike
 * `String` (an object without a prototype, a `toString` that throws).
 */
export const textOf = (thrown: unknown) =>
  typeof thrown === "string" ? thrown : inspect(thrown);

/**
 * A thrown value as a result's error (cucumber's): an Error as it is, any other value its text
 * (`textOf`: `null` and `undefined` too, as cucumber's `util.format` gives them).
 */
export const errorOf = (thrown: unknown): Error | string =>
  thrown instanceof Error ? thrown : textOf(thrown);

/** Whether `value` is a promise, or anything with a `then` (as cucumber tells a promise apart). */
const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  (typeof value === "object" || typeof value === "function") &&
  value !== null &&
  "then" in value &&
  typeof value.then === "function";

/**
 * What a step's or hook's code did: its result, or its error (cucumber's, for the message) with
 * the real failure (the test's error is built from it). Told apart by `failure`.
 */
export type UserCodeOutcome =
  { result: unknown; failure?: undefined } | FailedOutcome;

/** A failed `UserCodeOutcome`. */
export interface FailedOutcome {
  error: Error | string;
  failure: { value: unknown };
}

/** A failure's outcome: `thrown` as its error (`null` and `undefined` cucumber's own text). */
export const failed = (thrown: unknown): FailedOutcome => ({
  error:
    thrown === undefined || thrown === null
      ? new Error("Promise rejected without a reason")
      : errorOf(thrown),
  failure: { value: thrown },
});

/** An aborted run's call: it fails with the abort's reason, its code not called. */
export const abortedOutcome = (signal: AbortSignal | undefined) =>
  signal?.aborted ? failed(signal.reason) : undefined;

export const runUserCode = async ({
  args,
  thisArg,
  fn,
  timeout,
  uncaught,
  timers,
  signal,
  callback,
}: {
  args: readonly unknown[];
  thisArg: unknown;
  fn: (...args: unknown[]) => unknown;
  timeout: number;
  uncaught: Uncaught;
  timers: Timers;
  /** Its run's abort: the call fails with its reason (none: it can't be aborted). */
  signal?: AbortSignal | undefined;
  /** Whether the code may take cucumber's callback (its convention's `callback`). */
  callback: boolean;
}): Promise<UserCodeOutcome> => {
  const aborted = abortedOutcome(signal);
  if (aborted) {
    return aborted;
  }
  const {
    promise: callbackPromise,
    resolve,
    reject,
  } = Promise.withResolvers<unknown>();
  const argsArray = callback
    ? [
        ...args,
        (error: unknown, result: unknown) => {
          if (error !== undefined && error !== null) {
            reject(error);
          } else {
            resolve(result);
          }
        },
      ]
    : [...args];
  let returned: unknown;
  try {
    returned = fn.apply(thisArg, argsArray);
  } catch (thrown) {
    return {
      error: errorOf(thrown),
      failure: { value: thrown },
    };
  }
  const callbackInterface = callback && fn.length === argsArray.length;
  const promiseInterface = isThenable(returned);
  if (callbackInterface && promiseInterface) {
    const error = new Error(
      "function uses multiple asynchronous interfaces: callback and promise\n" +
        "to use the callback interface: do not return a promise\n" +
        "to use the promise interface: remove the last argument to the function",
    );
    return { error, failure: { value: error } };
  }
  let running: PromiseLike<unknown>;
  if (callbackInterface) {
    running = callbackPromise;
  } else if (isThenable(returned)) {
    running = returned;
  } else {
    return { result: returned };
  }
  // What stops waiting for it: an uncaught error, its timeout, its run's abort.
  const { promise: stopped, reject: stop } = Promise.withResolvers<never>();
  const unlisten = uncaught(stop);
  const timer =
    timeout >= 0
      ? timers.setTimeout(() => {
          stop(
            new Error(
              `function timed out, ensure the ${callbackInterface ? "callback is executed" : "promise resolves"} within ${String(timeout)} milliseconds`,
            ),
          );
        }, timeout)
      : undefined;
  const abort = () => {
    stop(signal?.reason);
  };
  signal?.addEventListener("abort", abort);
  // Aborted by its own synchronous part (no event comes after it).
  if (signal?.aborted) {
    abort();
  }
  try {
    return { result: await Promise.race([running, stopped]) };
  } catch (thrown) {
    return failed(thrown);
  } finally {
    unlisten?.();
    if (timeout >= 0) {
      timers.clearTimeout(timer);
    }
    signal?.removeEventListener("abort", abort);
  }
};
