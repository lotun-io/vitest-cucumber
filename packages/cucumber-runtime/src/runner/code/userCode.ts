// Runs a function of the support code's (a step's or hook's code, a transformer, a maker) as
// cucumber's user code runner does (a port of 13.3.0's `lib/user_code_runner.ts`), inside its limit,
// with a signal of its own (`./timeoutController.ts`).
//
// - Called as cucumber calls it: one more argument than it's given is a callback (where its convention
//   has one), a returned promise is awaited, both is cucumber's error.
// - It's over when it ends or its time is up, whichever comes first. Its time up, it fails with its
//   timeout and its signal aborts; its code is left running (nothing can stop it), whatever it does then
//   dropped, as every JavaScript test runner does: what must be cleaned up is an After hook's.
// - Its run cancelled: its signal aborts, for the cancel's reason, and it's still waited for within its
//   limit, so nothing cleans up what it uses. Ended well, it fails with that reason (the run is to stop);
//   its own error is its failure; one that goes on until its time is up fails with its timeout. Failed
//   with the cancel's reason, whoever threw it, its failure is `cancelled`.
// - The host hears of each failure (`beforeError`), as it's known, and gives the error to show: it may take
//   its time (a timeout's, before the signal aborts).
// - Its limit counts from its start, its synchronous part too: code that blocked past it, so that no
//   timer fired, fails all the same, as Vitest's does (vitest-dev/vitest#2920; cucumber passes it).
//   Its own error, late or not, stays its failure. A limit of `0` fails only what's awaited, as
//   cucumber's timer does.
// - An uncaught error while it runs fails it at once, cancelled or not. Out of its time, it waits one turn
//   for what its aborted signal rejects, awaited by nobody, and drops it: the next function would fail
//   with it. A later error of its code is the host's.
// - Its failure is the value it threw, as it is, with cucumber's error of it (`../results/failure.ts`).
// Anywhere.
import type { CurrentDefinition } from "../../types/around.ts";
import type { CodeCall } from "../../types/convention.ts";
import type {
  BeforeDefinition,
  BeforeError,
  Timeouts,
} from "../../types/run.ts";
import type { Timers, Uncaught } from "../../types/runtimeEnvironment.ts";
import type { OwnTimeout } from "../../types/supportCode.ts";
import { RuntimeError, type TimeoutDetails } from "../../utils/errors.ts";
import {
  cancelledBy,
  failedBy,
  failureOf,
  failureWith,
  rejectionOf,
  type FailedOutcome,
} from "../results/failure.ts";
import type { SharedTime } from "./sharedTime.ts";
import { createTimeoutController } from "./timeoutController.ts";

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

/** A cancelled run's call (`signal`, the run's): it fails with the cancel's reason, its code not called. */
export const abortedOutcome = (signal: AbortSignal | undefined) =>
  signal?.aborted ? cancelledBy(rejectionOf(signal.reason)) : undefined;

/** What every function of a run is given: the environment's timers and errors, the host's options. */
export interface RunBounds {
  uncaught: Uncaught;
  timers: Timers;
  /** Whether the host holds what runs (`RuntimeEnvironment["isPaused"]`), if it can. */
  isPaused: (() => boolean) | undefined;
  /** The run's limits: the settings', each replaced by the host's for this run. */
  timeouts: Timeouts;
  /** The run's cancel (none: what runs can't be cancelled, as what cleans up). */
  signal: AbortSignal | undefined;
  beforeDefinition: BeforeDefinition | undefined;
  beforeError: BeforeError | undefined;
}

/** A function's limit: how long it may take, and which limit that is, as its timeout's error says. */
export interface FunctionLimit {
  kind: TimeoutDetails["kind"];
  /** In milliseconds: none without one; `0`, nothing left of the time it shares: at once. */
  timeout: number | undefined;
  /** The time it shares, `timeout` what's left of it: spent as it runs, its error naming all of it. */
  shared?: SharedTime;
}

/**
 * A function's limit, asked as it starts: its own timeout, else its kind's `fallback`; with neither,
 * or `0`, what's left of the time it `shares` (none: no limit).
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
    const timeout = own?.() ?? fallback ?? 0;
    if (timeout > 0) {
      return { kind, timeout };
    }
    const shared = shares?.();
    return shared
      ? { kind: "scenario", timeout: shared.left(), shared }
      : { kind, timeout: undefined };
  };

/** Whose limit ran out, as a timeout says it. */
const subject = { step: "Step", hook: "Hook", scenario: "Scenario" };

/** The timeout of `definition`, stopped by the limit `timeout`. */
const timeoutErrorOf = (
  timeout: TimeoutDetails,
  definition: CurrentDefinition,
) =>
  new RuntimeError(
    `${subject[timeout.kind]} timed out in ${String(timeout.milliseconds)}ms`,
    { kind: "timeout", timeout, definition },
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

/**
 * Runs `code`: its outcome, a failure's with the function that failed. It never rejects: whatever throws
 * as it runs is its failure (its code; its limit, as it's asked; what it returned, read as a promise;
 * the host's `beforeDefinition`).
 */
export const runUserCode = async (code: UserCode): Promise<UserCodeOutcome> => {
  const outcome = await runLimited(code).catch(failureOf);
  return outcome.failure ? failedBy(outcome, code.definition) : outcome;
};

/** Runs `code` inside its limit, asked as it starts. */
const runLimited = async (code: UserCode): Promise<UserCodeOutcome> => {
  const aborted = abortedOutcome(code.bounds.signal);
  if (aborted) {
    return aborted;
  }
  const limit = code.limitOf();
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
  const { uncaught, timers, isPaused, signal, beforeDefinition, beforeError } =
    bounds;
  const { timeout } = limit;
  const { promise: outcome, resolve } =
    Promise.withResolvers<UserCodeOutcome>();
  let over = false;
  /** It's over, with `outcomeOf`'s outcome (its failure, if that throws): its first end alone counts. */
  const end = (outcomeOf: () => UserCodeOutcome) => {
    if (over) {
      return;
    }
    over = true;
    try {
      resolve(outcomeOf());
    } catch (thrown) {
      resolve(failureOf(thrown));
    }
  };
  /** Its timeout's failure, however it's found out (its timer, or its late end). */
  const timeoutFailure = () => {
    limit.shared?.runOut();
    return failureOf(
      timeoutErrorOf(
        { kind: limit.kind, milliseconds: limit.shared?.total ?? timeout ?? 0 },
        definition,
      ),
    );
  };
  /** Its timeout, once its time was up before it ended. */
  let expired: FailedOutcome | undefined;
  const own = createTimeoutController({
    timeout,
    timers,
    expired: () => {
      end(() => (expired = timeoutFailure()));
    },
    isPaused,
    restarted: limit.shared?.restart,
  });
  const { args, thisArg, invalid } = call(own.signal);
  if (invalid !== undefined) {
    // Cucumber's message is text; the test's error, an Error of it.
    return failureWith(invalid, new Error(invalid));
  }
  beforeDefinition?.({
    definition,
    timeout,
    signal: own.signal,
  });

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

  /**
   * Its outcome as its code ended with `result`: its timeout's, past its limit; the cancel's, once
   * cancelled (it ended well, the run is to stop all the same). With nothing left of the time it
   * shares, what ends at once passes.
   */
  const outcomeWith = (result: unknown): UserCodeOutcome => {
    if (own.timedOut()) {
      return timeoutFailure();
    }
    return own.signal.aborted ? rejectionOf(own.signal.reason) : { result };
  };
  const cancel = () => {
    if (!over) {
      own.abort(signal?.reason);
    }
  };
  let stopListening: (() => void) | undefined;
  /** Calls its code, each way it may end an `end`; what this throws is one more. */
  const start = () => {
    const returned = fn.apply(thisArg, argsArray);
    const promiseInterface = isThenable(returned);
    if (callbackInterface && promiseInterface) {
      throw new Error(
        "function uses multiple asynchronous interfaces: callback and promise\n" +
          "to use the callback interface: do not return a promise\n" +
          "to use the promise interface: remove the last argument to the function",
      );
    }
    if (!callbackInterface && !promiseInterface) {
      end(() => outcomeWith(returned));
      return;
    }
    const fails = (thrown: unknown) => {
      end(() => rejectionOf(thrown));
    };
    void Promise.resolve(
      callbackInterface ? callbackEnd.promise : returned,
    ).then((result) => {
      end(() => outcomeWith(result));
    }, fails);
    const unlisten = uncaught(fails);
    signal?.addEventListener("abort", cancel);
    stopListening = () => {
      unlisten?.();
      signal?.removeEventListener("abort", cancel);
    };
    // Cancelled by its own synchronous part (no event comes after it).
    if (signal?.aborted) {
      cancel();
    }
  };
  /** `failed` with the error the host gives for it, cancelled if it failed with the cancel's reason. */
  const asShown = async (failed: FailedOutcome): Promise<FailedOutcome> => {
    const { value } = failed.failure;
    const error = beforeError
      ? await beforeError({ definition, error: value })
      : value;
    const shown = error === value ? failed : rejectionOf(error);
    return signal?.aborted && value === signal.reason
      ? cancelledBy(shown)
      : shown;
  };
  own.start();
  try {
    try {
      start();
    } catch (thrown) {
      end(() => failureOf(thrown));
    }
    const ended = await outcome;
    const shown = ended.failure ? await asShown(ended).catch(failureOf) : ended;
    if (expired) {
      own.abort(expired.failure.value);
      // What the abort rejects, awaited by nobody, is heard here, not as the next function's.
      await new Promise<void>((next) => {
        timers.setTimeout(next, 0);
      });
    }
    return shown;
  } finally {
    own.stop();
    stopListening?.();
  }
};
