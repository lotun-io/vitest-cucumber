// A definition's code run inside a host's around (`../types/around.ts`: `aroundStep`,
// `aroundCaseHook`, `aroundStepHook`, `aroundRunHook`). The around gets `run`, which runs the code
// once (a second call, the same promise) and rejects with its real failure as it is; the code's own
// outcome is the result, whatever the around does:
// - it swallows the rejection, or throws something else (e.g. a copy for its own report): the
//   code's failure stays the result;
// - it fails while the code passed, or settles without calling `run`: the result is that failure
//   (the host's: never called, the runtime's error naming the around);
// - it settles before `run` does: the result waits for the code.
// A rejection the around never awaits is handled here (none unhandled). The around isn't timed: the
// code's timeout bounds `run`. Anywhere.
import type { Around } from "../types/around.ts";
import { runtimeUserError } from "../utils/errors.ts";

/** The host's around of one run of a definition, if it has one: its name, what it's told. */
export interface AroundOf<Info> {
  around: Around<Info> | undefined;
  /** The setting's name (`aroundStep`, …), for the error of one that never calls `run`. */
  name: string;
  info: Info;
}

/**
 * Runs `call` (a definition's run: its outcome, failed with its real failure) inside `around`: its
 * outcome by the rules above, `failedWith` making a failed one of a host's failure (with the code's
 * outcome, if it ran).
 */
export const runAround = async <
  Info,
  T extends { failure?: { value: unknown } },
>(
  { around, name, info }: AroundOf<Info>,
  call: () => Promise<T>,
  failedWith: (value: unknown, ran: T | undefined) => T,
): Promise<T> => {
  if (!around) {
    return call();
  }
  /** The code's outcome, once `run` was called. */
  let ran: Promise<T> | undefined;
  /** What `run` gives: the code's outcome, its failure a rejection. */
  let run: Promise<void> | undefined;
  const runOnce = () => {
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
  try {
    await around(info, runOnce);
  } catch (thrown) {
    failure = { value: thrown };
  }
  if (!ran) {
    return failedWith(
      failure
        ? failure.value
        : runtimeUserError(
            `${name} settled without calling run: an around runs the code it's given`,
          ),
      undefined,
    );
  }
  const outcome = await ran;
  return outcome.failure || !failure
    ? outcome
    : failedWith(failure.value, outcome);
};
