// A definition's code run inside a host's around (`../../types/around.ts`), whose `run` runs the code
// once (a second call, the same promise) and rejects with its real failure. The code's own outcome is
// the result, whatever the around does:
// - it swallows the rejection, or throws something else (a copy for its own report): the code's
//   failure stays;
// - it fails while the code passed, or settles without calling `run`: that's the failure;
// - it settles before `run` does: the result waits for the code;
// - its run is cancelled: it's no longer awaited; one that hasn't called `run` yet fails with the
//   reason, and runs nothing if it calls it later.
// The around isn't timed, the code is. Anywhere.
import type { Around } from "../../types/around.ts";
import { RuntimeError } from "../../utils/errors.ts";

/** What releases a run's arounds: settled as `signal` aborts, never without one. */
const abortOf = (signal: AbortSignal | undefined) => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  const release = () => {
    resolve(undefined);
  };
  signal?.addEventListener("abort", release);
  if (signal?.aborted) {
    release();
  }
  return {
    aborted: promise,
    stopListening: () => {
      signal?.removeEventListener("abort", release);
    },
  };
};

/**
 * Runs `call` (a definition's run: its outcome, failed with its real failure) inside `around`: its
 * outcome by the rules above, `failedWith` making a failed one of a host's failure (with the code's
 * outcome, if it ran); `signal` the run's abort.
 */
export const runAround = async <
  Info extends { kind: string },
  T extends { failure?: { value: unknown } },
>(
  { around, info }: { around: Around<Info> | undefined; info: Info },
  call: () => Promise<T>,
  failedWith: (value: unknown, ran: T | undefined) => T,
  signal?: AbortSignal,
): Promise<T> => {
  if (!around) {
    return call();
  }
  /** The code's outcome, once `run` was called. */
  let ran: Promise<T> | undefined;
  /** What `run` gives: the code's outcome, its failure a rejection. */
  let run: Promise<void> | undefined;
  /** Whether the run was aborted before the around called `run`: the code never runs. */
  let released = false;
  const runOnce = () => {
    if (released) {
      return Promise.reject(signal?.reason as Error);
    }
    if (!run) {
      ran = call();
      run = ran.then((outcome) => {
        if (outcome.failure) {
          throw outcome.failure.value;
        }
      });
      // The around may not await it: its rejection is the code's outcome, read below.
      run.catch(() => undefined);
    }
    return run;
  };
  let failure: { value: unknown } | undefined;
  const { aborted, stopListening } = abortOf(signal);
  try {
    await Promise.race([around(info, runOnce), aborted]);
  } catch (thrown) {
    failure = { value: thrown };
  } finally {
    stopListening();
  }
  if (!ran && signal?.aborted) {
    released = true;
    return failedWith(signal.reason, undefined);
  }
  if (!ran) {
    return failedWith(
      failure
        ? failure.value
        : new RuntimeError(
            `around settled without calling run for a ${info.kind}: it runs the code it's given`,
            { kind: "user" },
          ),
      undefined,
    );
  }
  const outcome = await ran;
  return outcome.failure || !failure
    ? outcome
    : failedWith(failure.value, outcome);
};
