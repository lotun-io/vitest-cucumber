// A file's `beforeAll` or `afterAll` timed by the plugin, not by Vitest: Vitest gives the plugin no
// hook timeout's error to change (`beforeAll` and `afterAll` have no `onTimeout`), so they are
// registered with Vitest's timeout off (`0`) and the plugin times their work at the project's
// `hookTimeout` (provided by main: `vi.setConfig()`'s isn't seen; `0`, none), on the real timers
// (`./realTimers.ts`). As it fires, its own `HookTimeoutError`, Vitest's message copied
// (`makeTimeoutError`'s), its stack with what's running's definition first (a BeforeAll or AfterAll
// hook, the run's context's maker making it, `sb({ context })`'s call: `withRunHookFrame`,
// `../errors/stacks.ts`' `withFrames`, `../scenario/outcome.ts`' `definitionFrame`), its `cause`
// that definition's kind (`./timeoutCause.ts`); nothing running (the support code loading), no
// cause. The work goes on, as with Vitest's own timeout. Vitest's hosts only.
import type { CurrentDefinition } from "@lotun/cucumber-runtime";
import { inject } from "vitest";
import type {} from "../../types/providedContext.ts";
import {
  type CallFrame,
  type StepFrame,
  withFrames,
} from "../errors/stacks.ts";
import { definitionFrame, type ScenarioOf } from "../scenario/outcome.ts";
import { realTimers } from "./realTimers.ts";
import { timeoutCause } from "./timeoutCause.ts";

/** What tells the running run hook's place: the runtime, the project's root, the calls' frames. */
export interface RunHookSource extends Pick<ScenarioOf, "root" | "callFrames"> {
  /** The runtime's `currentDefinition`. */
  running: () => CurrentDefinition | undefined;
}

/** Where `running` was defined, if it's what a file's `beforeAll` or `afterAll` runs. */
const runHookPlace = (running: CurrentDefinition | undefined) => {
  switch (running?.kind) {
    case "BeforeAll":
    case "AfterAll":
      return running.hook.sourceReference;
    case "Context":
      return running.sourceReference;
    default:
      return undefined;
  }
};

/**
 * `stack` with `running`'s definition first, if it's a BeforeAll or AfterAll hook, or the run's
 * context's maker (`sb({ context })`: the first run of BeforeAll hooks makes it), with a place;
 * else as it is.
 */
export const withRunHookFrame = (
  stack: string,
  running: CurrentDefinition | undefined,
  source: Pick<RunHookSource, "root" | "callFrames">,
) => {
  const place = runHookPlace(running);
  if (!place) {
    return stack;
  }
  const { uri, location } = place;
  const frames: (StepFrame | CallFrame)[] =
    uri === undefined || !location
      ? []
      : [definitionFrame(source, uri, location)];
  return frames.length === 0 ? stack : withFrames(stack, frames);
};

/**
 * Vitest's `HookTimeoutError` of `timeout`, as the plugin makes it: Vitest's message, the stack's
 * header renamed as Vitest renames it (a V8 stack's; a Firefox or Safari stack has none), what
 * `source` names running first in it and as its cause.
 */
export const hookTimeoutError = (
  timeout: number,
  source: RunHookSource | undefined,
) => {
  const message = `Hook timed out in ${timeout}ms.\nIf this is a long-running hook, pass a timeout value as the last argument or configure it globally with "hookTimeout".`;
  const error = new Error(message);
  // Read before the name is set: V8 writes a stack's header as it's first read.
  const stack = (error.stack ?? "").replace(
    `Error: ${message}`,
    `HookTimeoutError: ${message}`,
  );
  error.name = "HookTimeoutError";
  const running = source?.running();
  error.stack = source ? withRunHookFrame(stack, running, source) : stack;
  if (running) {
    error.cause = timeoutCause(running);
  }
  return error;
};

/**
 * `work`'s outcome, or the plugin's `HookTimeoutError` (`hookTimeoutError`, what `source()` names
 * running then) once the project's `hookTimeout` passed first. For a hook registered with Vitest's
 * timeout off.
 */
export const withinHookTimeout = <T>(
  work: () => Promise<T>,
  source: () => RunHookSource | undefined,
): Promise<T> => {
  const { hookTimeout } = inject("vitestCucumber");
  const run = Promise.resolve().then(work);
  if (!(hookTimeout > 0)) {
    return run;
  }
  return new Promise<T>((resolve, reject) => {
    const timer = realTimers.setTimeout(() => {
      reject(hookTimeoutError(hookTimeout, source()));
    }, hookTimeout);
    run.then(resolve, reject).finally(() => {
      realTimers.clearTimeout(timer);
    });
  });
};
