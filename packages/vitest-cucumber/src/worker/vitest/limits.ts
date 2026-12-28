// The limits of a run Vitest runs (the rules: `../platform/limits.ts`), of Vitest's config: its
// runner's (`./vitestRunner.ts`), read as each feature file starts (a setup file's `vi.setConfig()`
// in it, a test's not, as for Vitest's own). Vitest's hosts only.
import { createLimits, type VitestTimeouts } from "../platform/limits.ts";
import { vitestRunner } from "./vitestRunner.ts";

export { tagsTimeout } from "../platform/limits.ts";

/** Vitest's settings, as the feature file running found them. */
let config: VitestTimeouts;

/** Reads Vitest's config for the feature file that starts. */
export const readVitestConfig = () => {
  const { hookTimeout, testTimeout, tags = [] } = vitestRunner().config;
  config = { hookTimeout, testTimeout, tags };
};

/** Vitest's `hookTimeout`, for the feature file running. */
export const hookTimeout = () => config.hookTimeout;

export const {
  checkDefaults,
  globalTimeouts,
  scenarioTimeouts,
  withTagTimeouts,
} = createLimits(() => config);
