// A file's `beforeAll` or `afterAll` whose timeouts are reported at the BeforeAll or AfterAll hook
// running then: Vitest's `HookTimeoutError` takes its stack from an error Vitest makes as the hook
// is registered (`new Error("STACK_TRACE_ERROR")`), read only as the timeout fires
// (`makeTimeoutError`); a getter on that error's `stack` puts the running run hook's definition
// first (`withRunHookFrame`: `../errors/stacks.ts`' `withFrames`, `../scenario/outcome.ts`'
// `definitionFrame`), so Vitest's code frame is the hook's, not the plugin's registration. The
// error is caught as it's made: the global `Error` swapped for a proxy for that one synchronous
// registration (not public API: `notes/private-api.md`). None caught: the timeout left as Vitest
// reports it. Vitest's hosts only.
import type { CurrentDefinition } from "@lotun/cucumber-runtime";
import {
  type CallFrame,
  type StepFrame,
  withFrames,
} from "../errors/stacks.ts";
import { definitionFrame, type ScenarioOf } from "../scenario/outcome.ts";

/** What tells the running run hook's place: the runtime, the project's root, the calls' frames. */
export interface RunHookSource extends Pick<ScenarioOf, "root" | "callFrames"> {
  /** The runtime's `currentDefinition`. */
  running: () => CurrentDefinition | undefined;
}

/**
 * `stack` with `running`'s definition first, if it's a BeforeAll or AfterAll hook with a place;
 * else as it is.
 */
export const withRunHookFrame = (
  stack: string,
  running: CurrentDefinition | undefined,
  source: Pick<RunHookSource, "root" | "callFrames">,
) => {
  if (running?.kind !== "BeforeAll" && running?.kind !== "AfterAll") {
    return stack;
  }
  const { uri, location } = running.hook.sourceReference;
  const frames: (StepFrame | CallFrame)[] =
    uri === undefined || !location
      ? []
      : [definitionFrame(source, uri, location)];
  return frames.length === 0 ? stack : withFrames(stack, frames);
};

/** `saved`'s stack, from now on read with the running run hook's frame first (`source()`'s). */
const reportAtRunHooks = (
  saved: Error,
  source: () => RunHookSource | undefined,
) => {
  let original = saved.stack ?? "";
  Object.defineProperty(saved, "stack", {
    configurable: true,
    get: () => {
      const from = source();
      return from ? withRunHookFrame(original, from.running(), from) : original;
    },
    set: (value: unknown) => {
      original = String(value);
    },
  });
};

/**
 * Runs `register` (one Vitest hook's registration), catching the error Vitest makes as it registers
 * it (`new Error("STACK_TRACE_ERROR")`, through the global `Error`, swapped for that call); the
 * hook's timeouts then reported at the run hook `source()` names running (`source`: a function, the
 * runtime loaded only as the hook runs).
 */
export const atRunHooks = (
  register: () => void,
  source: () => RunHookSource | undefined,
) => {
  const original = globalThis.Error;
  let saved: Error | undefined;
  globalThis.Error = new Proxy(original, {
    construct: (target, args, newTarget) => {
      const error = Reflect.construct(target, args, newTarget) as Error;
      if (args[0] === "STACK_TRACE_ERROR") {
        saved = error;
      }
      return error;
    },
  });
  try {
    register();
  } finally {
    globalThis.Error = original;
  }
  if (saved) {
    reportAtRunHooks(saved, source);
  }
};
