// What differs between the hosts a feature file's scenarios run in (node mode's Vitest worker:
// `../node/host.ts`; browser mode's page: `../browser/host.ts`; Storybook's, the addon's): the
// runtime's settings, how a call's place is read, how a warning is shown, its own change of the
// plugin's conventions. Everything else is the same: the support code's import and the runtime
// (`./loadRuntime.ts`), the outcome, the errors; in a host Vitest runs, the feature's tests and the
// worker fixture (`../vitest/feature.ts`, `../vitest/workerFixture.ts`). Anywhere.
import type { RuntimeEnvironment } from "@lotun/cucumber-runtime";
import type { DefaultTimeouts } from "../../types/api.ts";
import type { Feature } from "../../types/feature.ts";
import type { PluginConventions } from "./conventions.ts";
import type { Locate } from "./locate.ts";

/**
 * What a host's runtime is made for: the project's root and the run's options (a feature's; a host
 * with no feature at hand, Storybook's preview, has them from its support module).
 */
export type FeatureRun = Pick<Feature, "cwd" | "options">;

export interface Host {
  /**
   * The runtime's environment (`RuntimeEnvironment`: its scope, uncaught errors, timers, its own
   * parameter types).
   */
  environment: RuntimeEnvironment;
  /** Where the recorded calls were made (`cwd`: the project's root, their `uri`s from it). */
  locate: (cwd: string) => Locate;
  /**
   * Shows the plugin's warning (`message` with its prefix; each once per runtime:
   * `./loadRuntime.ts`). A host Vitest runs: `console.warn`, which Vitest prints as the file's
   * output (Vitest's logger is main's).
   */
  warn: (message: string) => void;
  /**
   * The host's own change of the plugin's conventions (`./conventions.ts`), applied as a runtime is
   * made (after the support code loaded): node mode's, with `cucumberCompatibility()`, cucumber's
   * steps' data tables cucumber's own (`../node/conventions.ts`). Default: none.
   */
  conventions?: (conventions: PluginConventions) => PluginConventions;
  /**
   * Refuses the project's default timeouts (`.timeouts()`'s, called at `stack`) that aren't the
   * host's to read (`./limits.ts`: a name that's no tag's with a timeout). Default: none refused.
   */
  checkDefaults?: (defaults: DefaultTimeouts, stack: string) => void;
}
