// What differs between the hosts a feature file's scenarios run in (node mode's Vitest worker:
// `../node/host.ts`; browser mode's page: `../browser/host.ts`; Storybook's, the addon's): the
// runtime's settings, how the support code is imported (with cucumber's calls recorded too, where
// the host can), how a call's place is read. Everything else is the same: the runtime (`./loadRuntime.ts`), the
// outcome, the errors; in a host Vitest runs, the feature's tests and the worker fixture
// (`../vitest/feature.ts`, `../vitest/workerFixture.ts`). Anywhere.
import type { RuntimeEnvironment } from "@lotun/cucumber-runtime";
import type { Feature } from "../../types/feature.ts";
import type { Locate } from "./locate.ts";

/**
 * What a host's runtime is made for: the project's root and the run's options (a feature's; a host
 * with no feature at hand, Storybook's preview, has them from its support module).
 */
export type FeatureRun = Pick<Feature, "cwd" | "options">;

export interface Host {
  /**
   * The runtime's settings (its scope, timers, timeouts, its own parameter types; not the tags'
   * compiler, the plugin's: `./loadRuntime.ts`).
   */
  environment: RuntimeEnvironment;
  /**
   * Imports the support code (`importSupport`, the feature module's), a recording running (node
   * mode's `cucumberCompatibility()`: cucumber's calls recorded too, by its stand-in).
   */
  loadSupport: (
    run: FeatureRun,
    importSupport: () => Promise<void>,
  ) => Promise<void>;
  /** Where the recorded calls were made (`cwd`: the project's root, their `uri`s from it). */
  locate: (cwd: string) => Locate;
}
