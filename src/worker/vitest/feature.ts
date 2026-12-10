// A feature file's tests in a host Vitest runs (node mode's worker, browser mode's page:
// `../platform/host.ts`):
// the feature module calls its host's `feature()` (`featureRuntime`'s, `../node/feature.ts`,
// `../browser/feature.ts`), then the calls it gives back (`../../core/feature/featureModule.ts`).
// The support code and the BeforeAll and AfterAll hooks are the worker fixture's
// (`./workerFixture.ts`); each scenario's test runs its pickle (`@lotun/cucumber-runtime`) with its
// Gherkin tags. A host whose tests are another's (Storybook's story tests: the addon's, a story's
// play running the scenario) declares them itself and runs a scenario in its test with
// `runScenario`. Vitest's hosts only (a worker, Vitest's page).
import type { Pickle } from "@cucumber/messages";
import { describe, inject } from "vitest";
import type { Feature } from "../../types/feature.ts";
import { pluginError } from "../../utils/errors.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import { shownError } from "../errors/shownError.ts";
import type { Host } from "../platform/host.ts";
import { outcomeOf } from "../scenario/outcome.ts";
import {
  type CucumberWorker,
  featureTest,
  useWorkerFixture,
} from "./workerFixture.ts";

/** How a scenario's run ends its test, as Vitest's test context gives it. */
export interface ScenarioTestContext {
  /** Vitest's abort (its timeout, a bail, a cancelled run). */
  signal: AbortSignal;
  /** Skips the test, with a note. */
  skip: (note?: string) => never;
}

/** A host's `feature()`, which a feature module calls. */
export const featureRuntime =
  (host: Host) =>
  ({
    feature,
    importSupport,
  }: {
    feature: Feature;
    /** Imports the support files, in order. */
    importSupport: () => Promise<void>;
  }) => {
    const { cwd, uri, gherkin } = feature;
    const worker = useWorkerFixture({ feature, importSupport, host });
    /** The project's root, with `/` and no trailing one: the frames' (`../scenario/outcome.ts`). */
    const root = cwd.replace(/\/$/, "");

    /** The pickle on `line` (a scenario's, an example's). */
    const pickleAt = (line: number): Pickle => {
      const pickle = gherkin.pickles.find(
        (candidate) => candidate.location?.line === line,
      );
      if (!pickle) {
        throw pluginError(`no scenario at ${uri}:${String(line)}`, {
          internal: true,
        });
      }
      return pickle;
    };

    /**
     * Runs the pickle at Gherkin `line` on `cucumberWorker`'s runtime, in its test: throws its
     * failures, or skips the test.
     */
    const run = async (
      cucumberWorker: CucumberWorker,
      line: number,
      { signal, skip }: ScenarioTestContext,
    ) => {
      // Vitest's abort (its timeout, a bail, a cancelled run): the running step or Before hook
      // fails at once, the After hooks still run, nothing waits for its code (Vitest doesn't).
      const scenarioRun = await cucumberWorker.runtime
        .runScenario(gherkin.document, pickleAt(line), { signal })
        .catch((error: unknown) => {
          // A bug of the runtime's (a run's own failures are its results).
          throw shownError(error);
        });
      const outcome = outcomeOf(scenarioRun, {
        root,
        uri,
        colors: inject("vitestCucumber").colors,
        callFrames: cucumberWorker.callFrames,
      });
      if ("failures" in outcome) {
        throw thrownFor(outcome.failures, "the scenario failed");
      }
      if ("skip" in outcome) {
        skip(outcome.skip);
      }
    };

    return {
      /** A suite of the feature's: the feature, a rule, an outline. */
      describe: (name: string, body: () => void) => {
        describe(name, body);
      },
      /** A scenario's or an example's test: its pickle at its Gherkin `line`, with its tags. */
      scenarioTest: (
        name: string,
        { tags }: { tags: string[] },
        { line }: { line: number },
      ) => {
        // Never concurrent, whatever the config's `sequence.concurrent`: the support code's module
        // state, the worker's globals and its mocks are shared by every scenario the worker runs.
        // Destructured: Vitest reads a fixture test's first parameter for the fixtures it uses.
        featureTest(
          name,
          { tags, concurrent: false },
          ({ cucumberWorker, skip, signal }) =>
            run(cucumberWorker, line, { signal, skip }),
        );
      },
      /**
       * Runs the scenario, or example, at Gherkin `line` in the running test (one the host declared:
       * the worker fixture set up by the file's `beforeAll`): throws its failures, or skips it.
       */
      runScenario: (line: number, context: ScenarioTestContext) =>
        run(worker.current(), line, context),
    };
  };
