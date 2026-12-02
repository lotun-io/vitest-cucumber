// Cucumber's `wrapPromiseWithTimeout` (a copy of 13.3.0's `lib/time.ts`), on given timers (cucumber's
// `methods`: the runtime's, `../environment/timers.ts`, a host's real ones, not a test's fakes), else
// the global ones as they are when it's called. The runtime's timeouts, and a host's export of it.
// Anywhere.
import { currentTimers, type Timers } from "../environment/timers.ts";

/** Rejects if `promise` takes longer than `timeoutInMilliseconds`, with `timeoutMessage`. */
export const wrapPromiseWithTimeout = async <T>(
  promise: Promise<T>,
  timeoutInMilliseconds: number,
  timeoutMessage = "",
  timers: Timers = currentTimers(),
): Promise<T> => {
  let timeoutId: unknown;
  if (timeoutMessage === "") {
    timeoutMessage = `Action did not complete within ${String(timeoutInMilliseconds)} milliseconds`;
  }
  const timeoutPromise = new Promise<T>((_resolve, reject) => {
    timeoutId = timers.setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutInMilliseconds);
  });
  return await Promise.race([promise, timeoutPromise]).finally(() => {
    timers.clearTimeout(timeoutId);
  });
};
