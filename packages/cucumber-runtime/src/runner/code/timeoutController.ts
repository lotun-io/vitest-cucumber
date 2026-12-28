// The time and the signal of a function of the support code's (`./userCode.ts`): `expired` is called once
// its time is up, `abort` aborts its `signal` (its time is up, or its run was cancelled: the reason of
// what came first). Not `AbortSignal.timeout()`, which nothing stops (it would abort in a later step),
// and whose reason is its own.
//
// - Its time counts from `start`, on the host's timers and clock (`../../environment/timers.ts`).
// - Code that blocks lets no timer fire: `timedOut` tells by the clock, once it ended.
// - An abort leaves its time as it is: a cancelled function still has what's left of it to end.
// - `stop` as the function ends: no timer is left.
// - With the host's `isPaused` (`RuntimeEnvironment`), a pause gives it its whole time again: the
//   host's own pause, which it says. A `debugger` is none: it looks like code that blocks. Once
//   aborted, no pause does: nobody goes on with it.
// Anywhere.
import type { Timers } from "../../types/runtimeEnvironment.ts";

/** The longest delay a timer takes (a longer one fires at once: 2^31 - 1 ms, 24 days). */
const longestDelay = 2 ** 31 - 1;

/** How often a pause is looked for, in milliseconds. */
const beat = 50;

export const createTimeoutController = ({
  timeout,
  timers,
  expired,
  isPaused,
  restarted,
}: {
  /** In milliseconds: none without one; `0`, at once, for what's awaited. */
  timeout: number | undefined;
  timers: Timers;
  /** Called once its time is up: aborting its signal is the caller's. */
  expired: () => void;
  /** Whether the host holds what runs: with it, a pause starts its time again. */
  isPaused?: (() => boolean) | undefined;
  /** Told each time a pause started its time again. */
  restarted?: (() => void) | undefined;
}) => {
  const controller = new AbortController();
  let started = 0;
  let timer: unknown;
  let nextBeat: unknown;
  /** Whether the last look for a pause found one. */
  let paused = false;
  const stop = () => {
    timers.clearTimeout(timer);
    timers.clearTimeout(nextBeat);
  };
  /** Starts its time, from now. */
  const startTime = () => {
    started = timers.performanceNow();
    if (timeout !== undefined && timeout <= longestDelay) {
      timer = timers.setTimeout(() => {
        if (!restartedByPause()) {
          stop();
          expired();
        }
      }, Math.ceil(timeout));
    }
  };
  /** Whether there was a pause since the last look, or is one: its time started again, then. */
  const restartedByPause = () => {
    if (!isPaused || controller.signal.aborted) {
      return false;
    }
    const before = paused;
    paused = isPaused();
    if (!before && !paused) {
      return false;
    }
    timers.clearTimeout(timer);
    startTime();
    restarted?.();
    return true;
  };
  const lookEachBeat = () => {
    nextBeat = timers.setTimeout(() => {
      restartedByPause();
      lookEachBeat();
    }, beat);
  };
  return {
    signal: controller.signal,
    /** Starts its time. */
    start: () => {
      startTime();
      if (isPaused && timer !== undefined) {
        lookEachBeat();
      }
    },
    /** Aborts its signal, for `why`: what runs has the rest of its time to end. */
    abort: (why: unknown) => {
      timers.clearTimeout(nextBeat);
      controller.abort(why);
    },
    /** Whether its time is up by the clock, its timer fired or not (never with a timeout of `0`). */
    timedOut: () =>
      timeout !== undefined &&
      timeout > 0 &&
      !restartedByPause() &&
      timers.performanceNow() - started >= timeout,
    /** Stops its time. */
    stop,
  };
};
