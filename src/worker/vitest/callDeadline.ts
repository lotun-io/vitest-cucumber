// The deadline of each function the runtime runs, on Vitest's runner (`./vitestRunner.ts`), where
// the page's actions read it: one with no timeout of its own (`click()`, `expect.element`) takes
// what's left less a buffer (`derive()`), so it fails, saying what it waited for, before its
// function's limit does, and says it's pending (`track()`), so a timeout names it ("while waiting
// for click"). An action that fails as its function is told to stop is why it timed out: its error,
// which says more, is the function's (its own timeout may end just after the function's). A copy of
// Vitest 5.1.2's `TaskDeadline` (exported by no entry), what actions use of it: the runtime times
// each function and waits for it to end (`@lotun/cucumber-runtime`'s `runner/code/userCode.ts`), Vitest
// times none of the plugin's tests and hooks (declared with a timeout of `0`). One per function, none for one
// without a limit (a stale one would give its actions no time). Vitest's hosts only.
import type {
  BeforeDefinition,
  OnTimeout,
  TimeoutDetails,
} from "@lotun/cucumber-runtime";
import { waitingFor, type PendingAction } from "../scenario/timeoutError.ts";
import { realTimers } from "./realTimers.ts";
import { vitestRunner } from "./vitestRunner.ts";

/** What an action's own timeout is shorter by than what's left: it fails first. */
const derivedBuffer = 100;
interface Operation extends PendingAction {
  /** Its error, once it failed. */
  failure?: { value: unknown };
}

const now = () => realTimers.performanceNow();

export class CallDeadline {
  readonly endTime: number;
  readonly operations = new Set<Operation>();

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

  /** Registers an action (Vitest gives its own timeout too). */
  track<T>(
    name: string,
    promise: Promise<T>,
    _timeout: number,
    source?: Error,
  ): Promise<T> {
    const operation: Operation = { name, source };
    this.operations.add(operation);
    promise.then(
      () => this.operations.delete(operation),
      (value: unknown) => {
        operation.failure = { value };
        this.operations.delete(operation);
      },
    );
    return promise;
  }
}

/**
 * For one run of the runtime's: its `control`, each function's deadline put on the runner as it
 * starts, its actions told with its timeout (`onTimeout`); `end`, what was there before the run put
 * back.
 */
export const callDeadlines = () => {
  const runner = vitestRunner();
  const before = runner._deadline;
  /** Each function's, by what runs: a step's transformers run at once. */
  const deadlines = new Map<TimeoutDetails["definition"], CallDeadline>();
  const beforeDefinition: BeforeDefinition = ({ definition, timeout }) => {
    const deadline =
      timeout !== undefined && Number.isFinite(timeout)
        ? new CallDeadline(timeout)
        : undefined;
    runner._deadline = deadline;
    if (deadline) {
      deadlines.set(definition, deadline);
    }
  };
  const onTimeout: OnTimeout = (error) => {
    const actions = [
      ...(deadlines.get(error.timeout.definition)?.operations ?? []),
    ];
    waitingFor(error, actions);
    return (thrown) => actions.some(({ failure }) => failure?.value === thrown);
  };
  return {
    control: { beforeDefinition, onTimeout },
    end: () => {
      runner._deadline = before;
    },
  };
};
