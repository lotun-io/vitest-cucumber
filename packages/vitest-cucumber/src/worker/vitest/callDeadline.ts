// The deadline of each function the runtime runs, on Vitest's runner (`./vitestRunner.ts`), where
// the page's actions read it: one with no timeout of its own (`click()`, `expect.element`) takes
// what's left less a buffer (`derive()`), so it fails, saying what it waited for, before its
// function's limit does, and says it's pending (`track()`), so a timeout names it ("while waiting
// for click"). Its error comes from Vitest's server, late on a busy machine: as the function's time is up,
// one due by then is waited for (`settle()`), its error shown instead of the timeout. A copy of Vitest
// 5.1.2's `TaskDeadline` (exported by no entry) but for its timer: the runtime times each function
// (`@lotun/cucumber-runtime`'s `runner/code/userCode.ts`) and asks the host as one is up (its
// `beforeFailure`, then its `transformError`), Vitest times none of the plugin's tests and hooks (declared with a
// timeout of `0`). One per function, none for one without a limit (a stale one would give its actions
// no time). Vitest's hosts only.
import {
  RuntimeError,
  type BeforeDefinitionStart,
  type BeforeFailure,
  type CurrentDefinition,
  type TransformError,
} from "@lotun/cucumber-runtime";
import { waitingFor, type PendingAction } from "../scenario/timeoutError.ts";
import { realTimers } from "./realTimers.ts";
import { vitestRunner } from "./vitestRunner.ts";

/** What an action's own timeout is shorter by than what's left: it fails first. */
const derivedBuffer = 100;
/** How long an action's error is waited for past its own timeout, on its way from Vitest's server. */
const settleGrace = 500;

/** An action its function waits for. */
interface TrackedAction extends PendingAction {
  promise: Promise<unknown>;
  endTime: number;
}

const now = () => realTimers.performanceNow();

export class CallDeadline {
  readonly endTime: number;
  readonly #actions = new Set<TrackedAction>();

  constructor(timeout: number) {
    this.endTime = now() + timeout;
  }

  remaining() {
    return this.endTime - now();
  }

  exceeded() {
    return now() >= this.endTime;
  }

  /** The timeout of an action that must fail before its function does. */
  derive() {
    return Math.max(Math.floor(this.remaining()) - derivedBuffer, 1);
  }

  /** Registers an action, `timeout` its own. */
  track<T>(
    name: string,
    promise: Promise<T>,
    timeout: number,
    source?: Error,
  ): Promise<T> {
    const action = { name, source, promise, endTime: now() + timeout };
    this.#actions.add(action);
    const ended = () => this.#actions.delete(action);
    promise.then(ended, ended);
    return promise;
  }

  /**
   * The actions still pending as its time is up, once those due by then ended, or had `settleGrace` to:
   * rejects with the error of the first that fails.
   */
  async settle(): Promise<readonly PendingAction[]> {
    const due = [...this.#actions].filter(
      ({ endTime }) => endTime <= this.endTime,
    );
    if (due.length > 0) {
      const { promise: over, resolve } = Promise.withResolvers<undefined>();
      const until = Math.max(...due.map(({ endTime }) => endTime));
      const timer = realTimers.setTimeout(
        () => {
          resolve(undefined);
        },
        Math.max(until + settleGrace - now(), 0),
      );
      try {
        await Promise.race([
          Promise.all(due.map(({ promise }) => promise)),
          over,
        ]);
      } finally {
        realTimers.clearTimeout(timer);
      }
    }
    return [...this.#actions];
  }
}

/**
 * For one run of the runtime's: its `control`, each function's deadline put on the runner as it starts,
 * a timeout given the error of an action that was due, or naming those still pending; `end`, what was
 * there before the run put back.
 */
export const callDeadlines = () => {
  const runner = vitestRunner();
  const before = runner._deadline;
  /** Each function's, those running together too (a step's transformers). */
  const deadlines = new WeakMap<CurrentDefinition, CallDeadline>();
  /** What an action that was due failed with, by its function's timeout. */
  const due = new WeakMap<Error, Error>();
  const beforeDefinitionStart: BeforeDefinitionStart = ({
    definition,
    timeout,
  }) => {
    const deadline =
      timeout !== undefined && Number.isFinite(timeout)
        ? new CallDeadline(timeout)
        : undefined;
    runner._deadline = deadline;
    if (deadline) {
      deadlines.set(definition, deadline);
    }
  };
  const beforeFailure: BeforeFailure = async ({ definition, error }) => {
    const deadline = deadlines.get(definition);
    if (!deadline || !(error instanceof RuntimeError) || !error.timeout) {
      return;
    }
    try {
      waitingFor(error, await deadline.settle());
    } catch (failed) {
      if (failed instanceof Error) {
        due.set(error, failed);
      }
    }
  };
  const transformError: TransformError = ({ error }) => due.get(error) ?? error;
  return {
    control: { beforeDefinitionStart, beforeFailure, transformError },
    end: () => {
      runner._deadline = before;
    },
  };
};
