// A host's settings with the defaults for the ones it didn't give (`RuntimeEnvironment`); a run's
// settings by default the plugin's convention's (`defaultConvention`). Anywhere.
import type {
  ResolvedEnvironment,
  RuntimeEnvironment,
} from "../types/runtimeEnvironment.ts";
import type { Convention } from "../types/supportCode.ts";
import { variableScope } from "./scope.ts";
import { currentTimers } from "./timers.ts";
import { detectedUncaught } from "./uncaught.ts";

/** The convention a run's settings are from where the host names none (`settingsFrom`). */
const defaultConvention: Convention = "@lotun/vitest-cucumber";

export const resolveEnvironment = ({
  scope = variableScope(),
  uncaught = detectedUncaught,
  timers = currentTimers(),
  parameterTypes = [],
  settingsFrom = defaultConvention,
}: RuntimeEnvironment = {}): ResolvedEnvironment => ({
  scope,
  uncaught,
  timers,
  parameterTypes,
  settingsFrom,
});
