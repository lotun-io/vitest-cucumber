// Runs a function of the support code's (a step's or hook's code, a transformer, a maker) as
// cucumber's user code runner does (a port of 13.3.0's `lib/user_code_runner.ts`), inside its limit,
// with a signal of its own.
//
// - Called as cucumber calls it: one more argument than it's given is a callback (where its convention
//   has one), a returned promise is awaited, both is cucumber's error.
// - Stopped by its limit or its run's cancel: its signal aborts, then its code has `settleGrace` to
//   end, so what it does as it stops (its `finally`) is done before the hooks that clean up run. Past
//   that it's left running: nothing can stop it.
// - A timed out one fails with its timeout, whatever it does as it stops (but for a failure its host
//   knows to be the cause: `OnTimeout`). A cancelled one fails with the reason, unless it ends well:
//   it passed, the next to run fails with the reason, its code not called.
// - Its limit counts from its start, its synchronous part too: code that blocked past it, so that no
//   timer fired, fails all the same, as Vitest's does (vitest-dev/vitest#2920; cucumber passes it).
//   Its own error, late or not, stays its failure. A limit of `0` fails only what's awaited, as
//   cucumber's timer does.
// - An uncaught error while it runs fails it at once; one after it was stopped is dropped (what an
//   aborted signal rejects, awaited by nobody). Its listeners go as it settles: a later error of its
//   code is the host's.
// - Its failure is the value it threw, as it is; its error, cucumber's for the message, is that value
//   or, for one that isn't an Error, its text.
// Anywhere.
import { inspect } from "@vitest/utils/display";
import type { CurrentDefinition } from "../../types/around.ts";
import type { CodeCall } from "../../types/convention.ts";
import type { RunFailure } from "../../types/query.ts";
import type {
  BeforeDefinition,
  OnTimeout,
  TimeoutCause,
  Timeouts,
} from "../../types/run.ts";
import type { Timers, Uncaught } from "../../types/runtimeEnvironment.ts";
import type { OwnTimeout } from "../../types/supportCode.ts";
import {
  RuntimeError,
  type TimeoutDetails,
  type TimeoutLimit,
} from "../../utils/errors.ts";
import type { SharedTime } from "./sharedTime.ts";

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
  failure: RunFailure;
}

/** A failure's outcome: `thrown` as its error (`null` and `undefined` cucumber's own text). */
export const failed = (thrown: unknown): FailedOutcome => ({
  error:
    thrown === undefined || thrown === null
      ? new Error("Promise rejected without a reason")
      : errorOf(thrown),
  failure: { value: thrown },
});

/** What a function throws as it's called: its text, `null`'s and `undefined`'s too. */
const thrownOutcome = (thrown: unknown): FailedOutcome => ({
  error: errorOf(thrown),
  failure: { value: thrown },
});

/** A cancelled run's call: it fails with the cancel's reason, its code not called. */
export const abortedOutcome = (signal: AbortSignal | undefined) =>
  signal?.aborted ? failed(signal.reason) : undefined;

/** What every function of a run is given: the environment's timers and errors, the host's options. */
export interface RunBounds {
  uncaught: Uncaught;
  timers: Timers;
  /** The run's limits: the settings', each replaced by the host's for this run. */
  timeouts: Timeouts;
  /** The run's cancel (none: what runs can't be cancelled, as what cleans up). */
  signal: AbortSignal | undefined;
  beforeDefinition: BeforeDefinition | undefined;
  onTimeout: OnTimeout | undefined;
}

/** A function's limit: how long it may take, and which limit that is, as its timeout's error says. */
export interface FunctionLimit {
  kind: TimeoutLimit;
  /** In milliseconds: none without one, or negative; `0` at once. */
  timeout: number | undefined;
  /** The time it shares, `timeout` what's left of it: spent as it runs, its error naming all of it. */
  shared?: SharedTime;
}

/**
 * A function's limit, asked as it starts: its own timeout, else its kind's `fallback`; with neither,
 * or a negative one, what's left of the time it `shares` (none: no limit).
 */
export const functionLimit =
  ({
    kind,
    own,
    fallback,
    shares,
  }: {
    kind: "hook" | "step";
    own: OwnTimeout | undefined;
    fallback: number | undefined;
    /** The time it shares without a limit of its own: a scenario's, if the run has one. */
    shares?: () => SharedTime | undefined;
  }) =>
  (): FunctionLimit => {
    const timeout = own?.() ?? fallback;
    const shared =
      timeout === undefined || timeout < 0 ? shares?.() : undefined;
    return shared
      ? { kind: "scenario", timeout: shared.left(), shared }
      : { kind, timeout };
  };

/**
 * How long a function told to stop (its signal aborted: its timeout, its run's cancel) has to end, in
 * milliseconds, before the run goes on without it.
 */
const settleGrace = 500;

/** The longest delay a timer takes (a longer one fires at once: 2^31 - 1 ms, 24 days). */
const longestDelay = 2 ** 31 - 1;

/** How a function's code ended: with a result, or throwing. */
type CodeEnd = { result: unknown } | { thrown: unknown };

/**
 * Tells the host of a timeout (`onTimeout`, whose own error is nothing here): whether what the code
 * throws then is the timeout's cause.
 */
const causeOf = (
  onTimeout: OnTimeout | undefined,
  error: RuntimeError<"timeout">,
): TimeoutCause => {
  try {
    return onTimeout?.(error) ?? (() => false);
  } catch {
    return () => false;
  }
};

/** A timeout's error, cucumber's message on it; `callback`, whether its code took cucumber's. */
const timeoutErrorOf = (timeout: TimeoutDetails, callback: boolean) =>
  new RuntimeError(
    `function timed out, ensure the ${callback ? "callback is executed" : "promise resolves"} within ${String(timeout.milliseconds)} milliseconds`,
    { kind: "timeout", timeout },
  );

interface UserCode {
  fn: (...args: unknown[]) => unknown;
  /**
   * Its arguments and its `this`, given its signal; `invalid`, why it can't be called (its
   * failure).
   */
  call: (signal: AbortSignal) => CodeCall & { invalid?: string };
  /** What it is, as the host hears of it. */
  definition: CurrentDefinition;
  /** Its limit, asked as it starts: what that throws is its failure, its code not called. */
  limitOf: () => FunctionLimit;
  bounds: RunBounds;
  /** Whether the code may take cucumber's callback (its convention's `callback`). */
  callback: boolean;
}

/** Runs `code`: its outcome, a failure's with the function that failed. */
export const runUserCode = async (code: UserCode): Promise<UserCodeOutcome> => {
  const outcome = await runLimited(code);
  const { definition } = code;
  return outcome.failure
    ? { ...outcome, failure: { ...outcome.failure, definition } }
    : outcome;
};

/** Runs `code` inside its limit, asked as it starts. */
const runLimited = async (code: UserCode): Promise<UserCodeOutcome> => {
  const aborted = abortedOutcome(code.bounds.signal);
  if (aborted) {
    return aborted;
  }
  let limit: FunctionLimit;
  try {
    limit = code.limitOf();
  } catch (thrown) {
    return thrownOutcome(thrown);
  }
  const { shared } = limit;
  shared?.start();
  try {
    return await runWithin(limit, code);
  } finally {
    shared?.stop();
  }
};

/** Runs `code` inside `limit`. */
const runWithin = async (
  limit: FunctionLimit,
  { fn, call, definition, bounds, callback }: UserCode,
): Promise<UserCodeOutcome> => {
  const {
    uncaught,
    timers,
    signal: runSignal,
    beforeDefinition,
    onTimeout,
  } = bounds;
  const own = new AbortController();
  const { args, thisArg, invalid } = call(own.signal);
  if (invalid !== undefined) {
    // Cucumber's message is text; the test's error, an Error of it.
    return { error: invalid, failure: { value: new Error(invalid) } };
  }
  const timeout =
    limit.timeout !== undefined && limit.timeout >= 0
      ? limit.timeout
      : undefined;
  beforeDefinition?.({
    definition,
    timeout,
    signal: own.signal,
  });
  const started = timers.performanceNow();
  const elapsed = () => timers.performanceNow() - started;

  const callbackEnd = Promise.withResolvers<unknown>();
  const argsArray = callback
    ? [
        ...args,
        (error: unknown, result: unknown) => {
          if (error !== undefined && error !== null) {
            callbackEnd.reject(error);
          } else {
            callbackEnd.resolve(result);
          }
        },
      ]
    : [...args];
  const callbackInterface = callback && fn.length === argsArray.length;

  let timedOut: RuntimeError<"timeout"> | undefined;
  /** Its timeout's error: one, however it's found out (its timer, or its late end). */
  const timeoutError = () => {
    limit.shared?.runOut();
    return (timedOut ??= timeoutErrorOf(
      {
        limit: limit.kind,
        milliseconds: limit.shared?.total ?? timeout ?? 0,
        definition,
      },
      callbackInterface,
    ));
  };
  /** Its outcome as it ends with `result`: its timeout's, past its limit. */
  const ended = (result: unknown): UserCodeOutcome =>
    timeout !== undefined && timeout > 0 && elapsed() >= timeout
      ? failed(timeoutError())
      : { result };

  let returned: unknown;
  try {
    returned = fn.apply(thisArg, argsArray);
  } catch (thrown) {
    return thrownOutcome(thrown);
  }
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
    running = callbackEnd.promise;
  } else if (isThenable(returned)) {
    running = returned;
  } else {
    return ended(returned);
  }

  const { promise: outcome, resolve } =
    Promise.withResolvers<UserCodeOutcome>();
  let state: "running" | "stopping" | "settled" = "running";
  const settle = (value: UserCodeOutcome) => {
    state = "settled";
    resolve(value);
  };
  /** How its code ended. */
  const end: Promise<CodeEnd> = Promise.resolve(running).then(
    (result) => ({ result }),
    (thrown: unknown) => ({ thrown }),
  );
  let timer: unknown;
  /** Aborts its signal and waits for its code to end, `settleGrace` at most: then `outcomeOf` it. */
  const stop = (
    reason: unknown,
    outcomeOf: (end: CodeEnd | undefined) => UserCodeOutcome,
  ) => {
    state = "stopping";
    timers.clearTimeout(timer);
    timer = timers.setTimeout(() => {
      settle(outcomeOf(undefined));
    }, settleGrace);
    void end.then((ended) => {
      settle(outcomeOf(ended));
    });
    own.abort(reason);
  };
  const cancel = () => {
    if (state === "running") {
      const reason: unknown = runSignal?.reason;
      stop(reason, (end) => (end && "result" in end ? end : failed(reason)));
    }
  };
  const timeOut = () => {
    if (state === "running") {
      const error = timeoutError();
      const isCause = causeOf(onTimeout, error);
      stop(error, (end) =>
        failed(
          end && "thrown" in end && isCause(end.thrown) ? end.thrown : error,
        ),
      );
    }
  };
  void end.then((end) => {
    if (state === "running") {
      settle("thrown" in end ? failed(end.thrown) : ended(end.result));
    }
  });
  const unlisten = uncaught((thrown) => {
    if (state === "running") {
      settle(failed(thrown));
    }
  });
  if (timeout !== undefined && timeout <= longestDelay) {
    timer = timers.setTimeout(
      timeOut,
      Math.max(0, Math.ceil(timeout - elapsed())),
    );
  }
  runSignal?.addEventListener("abort", cancel);
  // Cancelled by its own synchronous part (no event comes after it).
  if (runSignal?.aborted) {
    cancel();
  }
  try {
    return await outcome;
  } finally {
    unlisten?.();
    timers.clearTimeout(timer);
    runSignal?.removeEventListener("abort", cancel);
  }
};
