// Node mode's settings of the runtime (`@lotun/cucumber-runtime`'s `RuntimeEnvironment`): the World
// and the context kept in an `AsyncLocalStorage`; the real timers (saved before the project's setup
// files: `./realTimers.ts`); no timeout of a definition's own by default, so Vitest's bound its
// scenario (`testTimeout`) and BeforeAll and AfterAll (`hookTimeout`).
import { asyncScope, type RuntimeEnvironment } from "@lotun/cucumber-runtime";
import { AsyncLocalStorage } from "node:async_hooks";
import { realTimers } from "./realTimers.ts";

export const nodeEnvironment = (): RuntimeEnvironment => ({
  scope: asyncScope(AsyncLocalStorage),
  timers: realTimers,
  defaultTimeouts: { test: -1, hook: -1 },
});
