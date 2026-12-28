// The time and the signal of a function of the support code's (`./userCode.ts`): `expired` is called once
// its time is up, `abort` aborts its `signal` (its time is up, or its run was cancelled: the reason of
// what came first). Not `AbortSignal.timeout()`, which nothing stops (it would abort in a later step),
// and whose reason is its own.
//
// - Its time counts from `start`, on the host's timers and clock (`../../environment/timers.ts`).
// - Code that blocks lets no timer fire: `timedOut` tells by the clock, once it ended.
// - An abort leaves its time as it is: a cancelled function still has what's left of it to end.
// - `stop` as the function ends: no timer is left.
// - Nothing pauses it: a host that holds a run (a step debugger) does it in its `around`, before the
//   function starts.
// Anywhere.
import type { Timers } from "../../types/runtimeEnvironment.ts";

/** The longest delay a timer takes (a longer one fires at once: 2^31 - 1 ms, 24 days). */
const longestDelay = 2 ** 31 - 1;

export const createTimeoutController = ({
  timeout,
  timers,
  expired,
}: {
  /** In milliseconds: none without one; `0`, at once, for what's awaited. */
  timeout: number | undefined;
  timers: Timers;
  /** Called once its time is up: aborting its signal is the caller's. */
  expired: () => void;
}) => {
  const controller = new AbortController();
  let started = 0;
  let timer: unknown;
  return {
    signal: controller.signal,
    /** Starts its time. */
    start: () => {
      started = timers.performanceNow();
      if (timeout !== undefined && timeout <= longestDelay) {
        timer = timers.setTimeout(expired, Math.ceil(timeout));
      }
    },
    /** Aborts its signal, for `why`: what runs has the rest of its time to end. */
    abort: (why: unknown) => {
      controller.abort(why);
    },
    /** Whether its time is up by the clock, its timer fired or not (never with a timeout of `0`). */
    timedOut: () =>
      timeout !== undefined &&
      timeout > 0 &&
      timers.performanceNow() - started >= timeout,
    /** Stops its time. */
    stop: () => {
      timers.clearTimeout(timer);
    },
  };
};
