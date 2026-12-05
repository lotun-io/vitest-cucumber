// Node mode's settings of the runtime (`@lotun/cucumber-runtime`'s `RuntimeEnvironment`): the World
// and the context in the worker's scope (`./scope.ts`, cucumber's `world` and `context` read it with
// `compatibility` naming cucumber: `./cucumberScope.ts`); the real timers (saved before the
// project's setup files: `../platform/realTimers.ts`); no timeout of a definition's own by default, so
// Vitest's bound its scenario (`testTimeout`) and BeforeAll and AfterAll (`hookTimeout`).
import type { RuntimeEnvironment } from "@lotun/cucumber-runtime";
import { realTimers } from "../platform/realTimers.ts";
import { nodeScope } from "./scope.ts";

export const nodeEnvironment: RuntimeEnvironment = {
  scope: nodeScope,
  timers: realTimers,
  defaultTimeouts: { test: -1, hook: -1 },
};
