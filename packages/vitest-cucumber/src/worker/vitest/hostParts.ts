// What a host does around a scenario in its test, timed as the scenario's own functions are (a
// story's loaders, its render: the addon's story tests), as Vitest times none of the plugin's tests:
// each part within the project's `hook` limit, or, with none (`0`), within one test timeout they
// share. Ended as the runtime ends them (`@lotun/cucumber-runtime`'s `runner/code/userCode.ts`): out of its
// time, a part fails with its timeout and the parts' signal aborts, its code left running; the test
// cancelled, the signal aborts and the part is still waited for within its limit: it fails with the
// cancel's reason if it ends well, else with its own error or its timeout. A page action due by then is
// waited for, its error the part's, one still pending named, by the part's deadline on Vitest's runner
// (`./callDeadline.ts`). Vitest's hosts only.
import type { Timeouts } from "@lotun/cucumber-runtime";
import { framesOf } from "../../utils/stackFrames.ts";
import {
  type PendingAction,
  timeoutErrorAt,
} from "../scenario/timeoutError.ts";
import { CallDeadline } from "./callDeadline.ts";
import { realTimers } from "./realTimers.ts";
import { vitestRunner } from "./vitestRunner.ts";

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
  const { hook = 0, scenario = 0 } = limits;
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
    /** Whether its time was up before it ended: `failed` is how it ends, then. */
    let expired = false;
    let ran = false;
    let timer: unknown;
    let started: number | undefined;
    const timeoutOf = (actions: readonly PendingAction[]) => {
      const names = actions.map((action) => action.name).join(", ");
      return timeoutErrorAt(
        `${name} timed out in ${String(total)}ms${names && ` while waiting for ${names}`}.\nIf this takes long, configure its limit with "${own ? "hookTimeout" : "testTimeout"}".`,
        framesOf(actions.at(-1)?.source?.stack ?? "").frames.map((call) => ({
          call,
        })),
      );
    };
    /** Its time is up: it fails, for its timeout or the error of an action that was due, and the signal aborts. */
    const timeOut = () => {
      expired = true;
      pause();
      Promise.resolve(deadline?.settle() ?? [])
        .then(timeoutOf)
        .catch((thrown: unknown) => thrown)
        .then((error) => {
          reject(error);
          timedOut.abort(error);
        })
        .catch(reject);
    };
    const pause = () => {
      realTimers.clearTimeout(timer as number);
      if (started !== undefined) {
        left -= realTimers.performanceNow() - started;
        started = undefined;
      }
    };
    const resume = () => {
      if (total > 0 && !expired && !ran) {
        started = realTimers.performanceNow();
        timer = realTimers.setTimeout(timeOut, Math.max(left, 0));
      }
    };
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
      if (expired) {
        return await failed;
      }
      if ("thrown" in ended) {
        throw ended.thrown;
      }
      signal.throwIfAborted();
      return ended.value;
    } finally {
      ran = true;
      pause();
      shared = left;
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
