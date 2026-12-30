// A host's feature runner: the support code loaded once (`./loadRuntime.ts`; a failed load kept,
// its error every caller's), the BeforeAll hooks run once after it, their outcome kept and given to
// every caller until the AfterAll hooks run (only if BeforeAll ran; BeforeAll may then run again),
// a scenario, or example, run by its Gherkin line. Each gives its run's outcome
// (`../scenario/outcome.ts`): the runner throws no run's failures, its host does, its own way (a
// Vitest host copies, `../errors/serializedErrors.ts`; Storybook's preview the values themselves),
// each error of a run as the plugin shows it (`shownError`) once it's made, so a hook's `result` has it too,
// and a `scenario.skip()` that comes too late, which no run reports;
// and says when BeforeAll and AfterAll run (Vitest's worker fixture, `../vitest/workerFixture.ts`;
// the preview's page and its stories). Every host's: Vitest's, and Storybook's preview (the
// addon's, `/internal/platform`). Vitest-free (ESLint's rule for `platform/`).
import type { Pickle } from "@cucumber/messages";
import type { RunControl, Runtime } from "@lotun/cucumber-runtime";
import type { Feature } from "../../types/feature.ts";
import { pluginError } from "../../utils/errors.ts";
import { shownError } from "../errors/shownError.ts";
import {
  outcomeOf,
  shownFailure,
  type RunOutcome,
} from "../scenario/outcome.ts";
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
 * how its outcome says things (its summary's colors: `ScenarioOf`).
 */
export type ScenarioRunnerOptions = Omit<
  Parameters<Runtime["runScenario"]>[0],
  "gherkinDocument" | "pickle"
> & {
  colors: boolean;
};

/** `control`, each of its run's errors, as the host gives it, as the plugin shows it. */
const withShownErrors = <Control extends RunControl>(
  control: Control,
): Control => ({
  ...control,
  transformError: (failed) =>
    shownError(control.transformError?.(failed) ?? failed.error),
});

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
        .beforeAll(withShownErrors(control))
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
      return outcomeOf(
        await runtime.afterAll(withShownErrors(control)),
        undefined,
        places,
      );
    },
    /**
     * Runs the host's own `code`, what it does around a scenario, timed as a hook (`name` in its
     * timeout): its failure thrown, as the plugin shows it.
     */
    runHostCode: async (hostCode: Parameters<Runtime["runHostCode"]>[0]) => {
      const { runtime } = await load();
      return runtime
        .runHostCode(withShownErrors(hostCode))
        .catch((error: unknown) => {
          throw shownFailure(error, { text: hostCode.name });
        });
    },
    /**
     * Runs `feature`'s scenario, or example, at Gherkin `line` (its abort and the host's arounds,
     * `options`): its outcome, its frames the feature's and the definitions' places.
     */
    runScenario: async (
      feature: Feature,
      line: number,
      { colors, ...options }: ScenarioRunnerOptions,
    ): Promise<RunOutcome> => {
      const pickle = scenarioAt(feature, line);
      const { runtime, callFrames } = await load();
      const run = await runtime
        .runScenario({
          gherkinDocument: feature.gherkin.document,
          pickle,
          ...withShownErrors(options),
        })
        .catch((error: unknown) => {
          // A bug of the runtime's (a run's own failures are its results).
          throw shownError(error);
        });
      return outcomeOf(run, {
        root: feature.cwd.replace(/\/$/, ""),
        uri: feature.uri,
        colors,
        callFrames,
      });
    },
  };
};

/** A host's feature runner (`createFeatureRunner`). */
export type FeatureRunner = ReturnType<typeof createFeatureRunner>;
