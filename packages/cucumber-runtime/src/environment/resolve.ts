// A host's settings with the defaults for the ones it didn't give (`RuntimeEnvironment`). Anywhere.
import type {
  ResolvedEnvironment,
  RuntimeEnvironment,
} from "../types/runtimeEnvironment.ts";
import { variableScope } from "./scope.ts";
import { currentTimers } from "./timers.ts";
import { detectedUncaught } from "./uncaught.ts";

/** Cucumber's default timeout (its `DEFAULT_TIMEOUT`, `setDefaultTimeout`'s default), in milliseconds. */
const cucumberTimeout = 5000;

export const resolveEnvironment = ({
  scope = variableScope(),
  uncaught = detectedUncaught,
  timers = currentTimers(),
  defaultTimeouts = { test: cucumberTimeout, hook: cucumberTimeout },
  aroundTestStep,
  aroundTestRunHook,
  compileTags = {},
  parameterTypes = [],
  snippets = "@lotun",
  "@cucumber": cucumber,
}: RuntimeEnvironment = {}): ResolvedEnvironment => ({
  scope,
  uncaught,
  timers,
  defaultTimeouts,
  compileTags,
  parameterTypes,
  snippets,
  ...(aroundTestStep && { aroundTestStep }),
  ...(aroundTestRunHook && { aroundTestRunHook }),
  ...(cucumber && { "@cucumber": cucumber }),
});
