// The time a scenario's functions with no limit of their own share (`Timeouts["scenario"]`,
// `../../types/run.ts`): spent while any of them runs, once for those that run together (a step's
// transformers). Anywhere.
import type { Timers } from "../../types/runtimeEnvironment.ts";

export interface SharedTime {
  /** All of it, in milliseconds. */
  readonly total: number;
  /** What's left of it, in milliseconds. */
  left(): number;
  /** One of its functions starts. */
  start(): void;
  /** One of its functions ended, or was stopped. */
  stop(): void;
  /** What runs starts again (a pause): what was left as it started is left again. */
  restart(): void;
  /** One of its functions ran it out: nothing's left, whatever the clock says (a timer's early). */
  runOut(): void;
}

export const createSharedTime = (
  total: number,
  { performanceNow }: Timers,
): SharedTime => {
  /** What was left as nothing ran last. */
  let left = total;
  let running = 0;
  let since = 0;
  const leftNow = () =>
    running > 0 ? Math.max(0, left - (performanceNow() - since)) : left;
  return {
    total,
    left: leftNow,
    start: () => {
      if (running === 0) {
        since = performanceNow();
      }
      running += 1;
    },
    stop: () => {
      left = running === 1 ? leftNow() : left;
      running -= 1;
    },
    restart: () => {
      since = performanceNow();
    },
    runOut: () => {
      left = 0;
    },
  };
};
