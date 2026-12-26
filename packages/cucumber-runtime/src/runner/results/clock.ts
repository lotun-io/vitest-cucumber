// Cucumber's stopwatch and timestamps (a port of 13.3.0's `lib/runtime/stopwatch.ts`), on the
// runtime's timers (`../../environment/timers.ts`: a host's real ones, so a test's fake timers don't
// change a result's duration or a message's timestamp). Anywhere.
import { TimeConversion, type Duration } from "@cucumber/messages";
import type { Timers } from "../../types/runtimeEnvironment.ts";

/** A zero duration (a result that didn't run). */
export const noDuration = (): Duration =>
  TimeConversion.millisecondsToDuration(0);

/** The clock on `timers`. */
export const createClock = ({ now, performanceNow }: Timers) => ({
  /** Now, as a message's timestamp. */
  timestamp: () => TimeConversion.millisecondsSinceEpochToTimestamp(now()),
  /** Starts a stopwatch: call the result for the duration since. */
  startStopwatch: () => {
    const started = performanceNow();
    return (): Duration =>
      TimeConversion.millisecondsToDuration(performanceNow() - started);
  },
});

export type Clock = ReturnType<typeof createClock>;
