// A host's feature runner: the support code loaded once (`./loadRuntime.ts`; a failed load kept,
// its error every caller's), the BeforeAll hooks run once after it, their outcome kept and given to
// every caller until the AfterAll hooks run (only if BeforeAll ran; BeforeAll may then run again),
// a scenario, or example, run by its Gherkin line. Each gives its run's outcome
// (`../scenario/outcome.ts`): the runner throws no run's failures, its host does, its own way (a
// Vitest host copies, `../errors/serializedErrors.ts`; Storybook's preview the values themselves),
// and says when BeforeAll and AfterAll run (Vitest's worker fixture, `../vitest/workerFixture.ts`;
// the preview's page and its stories). Every host's: Vitest's, and Storybook's preview (the
// addon's, `/internal/platform`). Vitest-free (ESLint's rule for `platform/`).
import type { Pickle } from "@cucumber/messages";
import type { RunControl, Runtime } from "@lotun/cucumber-runtime";
import type { Feature } from "../../types/feature.ts";
import { pluginError } from "../../utils/errors.ts";
import { shownError } from "../errors/shownError.ts";
import { outcomeOf, type RunOutcome } from "../scenario/outcome.ts";
import type { FeatureRun, Host } from "./host.ts";
import {
  loadRuntime,
  type ImportSupport,
  type LoadedRuntime,
} from "./loadRuntime.ts";

/** The project's support code, and the run it's loaded for (its root, the run's options). */
export interface FeatureSupport {
  importSupport: ImportSupport;
  run: FeatureRun;
}

/**
 * A scenario's run: what the runtime's `runScenario` takes (its abort, the host's around), and
 * how its outcome says things (its summary's colors, a hook's timeout's advice: `ScenarioOf`);
 * `stepsEnded` given its outcome so far, the run's own then its After hooks' alone.
 */
export type ScenarioRunnerOptions = Omit<
  NonNullable<Parameters<Runtime["runScenario"]>[2]>,
  "stepsEnded"
> & {
  colors: boolean;
  hookAdvice?: string;
  stepsEnded?: (outcome: RunOutcome) => Promise<void> | void;
};

/**
 * A feature runner on `host`, the support code `support`'s (asked once, as it first loads); its
 * own errors (a bug: no scenario at a line) `owner`'s (the plugin's without one).
 */
export const createFeatureRunner = ({
  host,
  support,
  owner,
}: {
  host: Host;
  support: () => Promise<FeatureSupport>;
  owner?: string;
}) => {
  /** The runtime, loaded once: its failure too. */
  let loaded: Promise<LoadedRuntime> | undefined;
  /** The BeforeAll hooks' outcome, until the AfterAll hooks run. */
  let beforeAllRun: Promise<RunOutcome> | undefined;

  /**
   * The runtime, its support code loaded once (its error each caller's); `loading`, the first
   * caller's, told each support file as its import starts.
   */
  const load = (loading?: (file: string) => void) =>
    (loaded ??= support().then(({ run, importSupport }) =>
      loadRuntime({ feature: run, importSupport, host }, loading),
    ));

  /** The scenario, or example, at `feature`'s Gherkin `line`. */
  const scenarioAt = ({ uri, gherkin }: Feature, line: number): Pickle => {
    const pickle = gherkin.pickles.find(
      (candidate) => candidate.location?.line === line,
    );
    if (!pickle) {
      throw pluginError(`no scenario at ${uri}:${String(line)}`, {
        internal: true,
        ...(owner === undefined ? {} : { owner }),
      });
    }
    return pickle;
  };

  return {
    load,
    scenarioAt,
    /**
     * Runs the BeforeAll hooks, once, after the support code loaded (with the first caller's
     * `control`): their outcome, kept.
     */
    beforeAll: async (control: RunControl = {}): Promise<RunOutcome> => {
      const { runtime, ...places } = await load();
      beforeAllRun ??= runtime
        .beforeAll(control)
        .then((run) => outcomeOf(run, undefined, places));
      return beforeAllRun;
    },
    /**
     * Runs the AfterAll hooks, if the BeforeAll hooks ran (none otherwise: `undefined`): their
     * outcome. BeforeAll runs again for the next caller.
     */
    afterAll: async (
      control: RunControl = {},
    ): Promise<RunOutcome | undefined> => {
      if (!beforeAllRun) {
        return undefined;
      }
      beforeAllRun = undefined;
      const { runtime, ...places } = await load();
      return outcomeOf(await runtime.afterAll(control), undefined, places);
    },
    /**
     * Runs `feature`'s scenario, or example, at Gherkin `line` (its abort and the host's arounds,
     * `options`): its outcome, its frames the feature's and the definitions' places.
     */
    runScenario: async (
      feature: Feature,
      line: number,
      { colors, hookAdvice, stepsEnded, ...options }: ScenarioRunnerOptions,
    ): Promise<RunOutcome> => {
      const pickle = scenarioAt(feature, line);
      const { runtime, callFrames } = await load();
      const scenario = {
        root: feature.cwd.replace(/\/$/, ""),
        uri: feature.uri,
        colors,
        hookAdvice,
        callFrames,
      };
      /** What `stepsEnded` was told of: how many results, which failures of the run. */
      let told: { results: number; failures: readonly unknown[] } | undefined;
      const run = await runtime
        .runScenario(feature.gherkin.document, pickle, {
          ...options,
          ...(stepsEnded && {
            stepsEnded: (ran) => {
              told = {
                results: ran.query.results().length,
                failures: ran.query.testRunFailures(),
              };
              return stepsEnded(outcomeOf(ran, scenario));
            },
          }),
        })
        .catch((error: unknown) => {
          // A bug of the runtime's (a run's own failures are its results).
          throw shownError(error);
        });
      if (!told) {
        return outcomeOf(run, scenario);
      }
      const { results, failures } = told;
      const { query } = run;
      return outcomeOf(
        {
          success: true,
          query: {
            ...query,
            results: () => query.results().slice(results),
            testRunFailures: () =>
              query
                .testRunFailures()
                .filter((failure) => !failures.includes(failure)),
          },
        },
        scenario,
      );
    },
  };
};

/** A host's feature runner (`createFeatureRunner`). */
export type FeatureRunner = ReturnType<typeof createFeatureRunner>;
