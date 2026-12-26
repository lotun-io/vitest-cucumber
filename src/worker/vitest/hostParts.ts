// What a host does around a scenario in its test, timed as the scenario's own functions are (a
// story's loaders, its render: the addon's story tests), as Vitest times none of the plugin's tests:
// each part within the project's `hook` limit, or, with none (`0`), within one test timeout they
// share. One rule for a timeout and for the test's cancel, the runtime's (`@lotun/cucumber-runtime`'s
// `runner/code/userCode.ts`): the parts' signal aborts, the part has half a second to end, then it fails,
// with its timeout or the cancel's reason (one that ended well after a cancel gives its value: the
// host sees the signal). A page action pending in it is named, its own error kept, by the part's
// deadline on Vitest's runner (`./callDeadline.ts`). Vitest's hosts only.
import type { Timeouts } from "@lotun/cucumber-runtime";
import { framesOf } from "../../utils/stackFrames.ts";
import { timeoutErrorAt } from "../scenario/timeoutError.ts";
import { CallDeadline } from "./callDeadline.ts";
import { realTimers } from "./realTimers.ts";
import { vitestRunner } from "./vitestRunner.ts";

/** How long a part told to stop has to end (the runtime's own, for a scenario's functions). */
const settleGrace = 500;

/** Runs code that has its own limits (a step's) inside a part: the part's time stands still. */
export type Untimed = (code: () => Promise<void>) => Promise<void>;

/** How a part ended. */
type PartEnd<T> = { value: T } | { thrown: unknown };

/** A host's parts of one test: `limits`, its scenario's; `signal`, its test's (a cancel). */
export const hostParts = ({
  limits,
  signal,
}: {
  limits: Timeouts;
  signal: AbortSignal;
}) => {
  const timedOut = new AbortController();
  const stopSignal = AbortSignal.any([signal, timedOut.signal]);
  const { hook = -1, scenario = -1 } = limits;
  const own = hook > 0;
  const total = own ? hook : scenario;
  /** What's left of the time the parts share. */
  let shared = scenario;

  /** Runs one part, `name` as its timeout says it. */
  const run = async <T>(
    name: string,
    part: (untimed: Untimed) => T | Promise<T>,
  ): Promise<T> => {
    // Nothing of the test starts after its cancel, or after a part that timed out.
    stopSignal.throwIfAborted();
    let left = own ? hook : shared;
    const deadline = total > 0 ? new CallDeadline(left) : undefined;
    const runner = vitestRunner();
    const before = runner._deadline;
    runner._deadline = deadline;

    const { promise: failed, reject } = Promise.withResolvers<never>();
    failed.catch(() => undefined);
    let stopped: { reason: unknown } | undefined;
    let timer: unknown;
    let started: number | undefined;
    /** Aborts the signal, then fails with `reason`, if the part doesn't end in time. */
    const stop = (reason: unknown) => {
      stopped = { reason };
      pause();
      timer = realTimers.setTimeout(() => {
        reject(reason);
      }, settleGrace);
    };
    let actions: CallDeadline["operations"] = new Set();
    const timeOut = () => {
      actions = new Set(deadline?.operations);
      const names = [...actions].map((action) => action.name).join(", ");
      const error = timeoutErrorAt(
        `${name} timed out in ${String(total)}ms${names && ` while waiting for ${names}`}.\nIf this takes long, configure its limit with "${own ? "hookTimeout" : "testTimeout"}".`,
        framesOf([...actions].at(-1)?.source?.stack ?? "").frames.map(
          (call) => ({ call }),
        ),
      );
      stop(error);
      timedOut.abort(error);
    };
    const pause = () => {
      realTimers.clearTimeout(timer as number);
      if (started !== undefined) {
        left -= realTimers.performanceNow() - started;
        started = undefined;
      }
    };
    const resume = () => {
      if (total > 0 && !stopped) {
        started = realTimers.performanceNow();
        timer = realTimers.setTimeout(timeOut, Math.max(left, 0));
      }
    };
    const cancel = () => {
      if (!stopped) {
        stop(signal.reason);
      }
    };
    signal.addEventListener("abort", cancel);
    resume();
    try {
      const ended = await Promise.race([
        failed,
        Promise.resolve(
          part(async (code) => {
            pause();
            try {
              await code();
            } finally {
              resume();
            }
          }),
        ).then(
          (value): PartEnd<T> => ({ value }),
          (thrown: unknown): PartEnd<T> => ({ thrown }),
        ),
      ]);
      const cause =
        "thrown" in ended &&
        (!stopped ||
          [...actions].some(({ failure }) => failure?.value === ended.thrown));
      if (cause) {
        throw ended.thrown;
      }
      if ("value" in ended && !timedOut.signal.aborted) {
        return ended.value;
      }
      throw stopped?.reason;
    } finally {
      stopped ??= { reason: undefined };
      pause();
      shared = left;
      signal.removeEventListener("abort", cancel);
      runner._deadline = before;
    }
  };

  return {
    /** Aborted as a part times out or the test is cancelled: what the parts are given. */
    signal: stopSignal,
    run,
  };
};

/** A host's parts (`hostParts`). */
export type HostParts = ReturnType<typeof hostParts>;
