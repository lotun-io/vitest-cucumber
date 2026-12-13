// A host's settings with the defaults for the ones it didn't give (`RuntimeEnvironment`). Anywhere.
import type {
  ResolvedEnvironment,
  RuntimeEnvironment,
} from "../types/runtimeEnvironment.ts";
import { variableScope } from "./scope.ts";
import { currentTimers } from "./timers.ts";
import { detectedUncaught } from "./uncaught.ts";

export const resolveEnvironment = ({
  scope = variableScope(),
  uncaught = detectedUncaught,
  timers = currentTimers(),
  parameterTypes = [],
  settingsFrom = "@lotun/vitest-cucumber",
}: RuntimeEnvironment = {}): ResolvedEnvironment => ({
  scope,
  uncaught,
  timers,
  parameterTypes,
  settingsFrom,
});
