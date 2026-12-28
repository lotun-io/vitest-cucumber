// Node mode's scope (`@lotun/cucumber-runtime`'s `Scope`): the running test case's World and the
// BeforeAll or AfterAll hook's context, each in an `AsyncLocalStorage`. One per worker (its module
// one instance): the runtime keeps them there (`./environment.ts`), and with
// `cucumberCompatibility("@cucumber/cucumber")`, cucumber's `world` and `context` read them
// (`./cucumberMethods.ts`). And which call is running, for its uncaught errors (`runningCall`).
// Node mode only.
import { asyncScope, type Scope } from "@lotun/cucumber-runtime";
import { AsyncLocalStorage } from "node:async_hooks";

const scope = asyncScope(AsyncLocalStorage);

/** Each call's own object, in the async context of its code. */
const calls = new AsyncLocalStorage<object>();

/** What tells the call whose code is running from any other (none: `undefined`). */
export const runningCall = () => calls.getStore();

export const nodeScope: Scope = {
  ...scope,
  withWorld: (world, run) => calls.run({}, () => scope.withWorld(world, run)),
  withContext: (context, run) =>
    calls.run({}, () => scope.withContext(context, run)),
};
