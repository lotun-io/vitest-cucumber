// Node mode's settings of the runtime (`@lotun/cucumber-runtime`'s `RuntimeEnvironment`): the World
// and the context in the worker's scope (`./scope.ts`, cucumber's `world` and `context` read it with
// `cucumberCompatibility("@cucumber/cucumber")`: `./cucumberMethods.ts`); the real timers (saved before the
// project's setup files: `../vitest/realTimers.ts`); an uncaught error the running call's failure
// only if that call's own code threw it (Node calls the listener in the throwing code's async
// context): one a call that ended left behind (a step that timed out, its timer throwing later)
// fails no other call, it's Vitest's unhandled error. Node mode only.
import {
  detectedUncaught,
  type RuntimeEnvironment,
} from "@lotun/cucumber-runtime";
import { realTimers } from "../vitest/realTimers.ts";
import { nodeScope, runningCall } from "./scope.ts";

export const nodeEnvironment: RuntimeEnvironment = {
  scope: nodeScope,
  timers: realTimers,
  uncaught: (fail) => {
    const listening = runningCall();
    let stop: (() => void) | undefined;
    const hear = (error: unknown) => {
      if (runningCall() === listening) {
        fail(error);
        return;
      }
      // Another call's, over by now: given to Vitest, which takes an error that another listener
      // hears as handled, so without this one (the user's own listener, if any, heard it already).
      stop?.();
      if (process.listenerCount("uncaughtException") === 1) {
        process.emit("uncaughtException", error as Error);
      }
      stop = detectedUncaught(hear);
    };
    stop = detectedUncaught(hear);
    return () => stop?.();
  },
};
