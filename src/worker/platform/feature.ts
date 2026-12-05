// A feature file's runtime in a host (node mode's Vitest worker, browser mode's page: `./host.ts`):
// the feature module calls its host's `feature()` (`featureRuntime`'s, `../node/feature.ts`,
// `../browser/feature.ts`), then the calls it gives back (`../../core/feature/featureModule.ts`).
// The support code and the BeforeAll and AfterAll hooks are the worker fixture's
// (`./workerFixture.ts`); each scenario's test runs its pickle (`@lotun/cucumber-runtime`) with its
// Gherkin tags. Anywhere.
import type { Pickle } from "@cucumber/messages";
import { describe, inject } from "vitest";
import type { Feature } from "../../types/feature.ts";
import { pluginError, shownError } from "../../utils/errors.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import { outcomeOf } from "../scenario/outcome.ts";
import type { Host } from "./host.ts";
import { featureTest, useWorkerFixture } from "./workerFixture.ts";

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
    useWorkerFixture({ feature, importSupport, host });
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
          async ({ cucumberWorker, skip, signal }) => {
            // Vitest's abort (its timeout, a bail, a cancelled run): the running step or Before hook
            // fails at once, the After hooks still run, nothing waits for its code (Vitest doesn't).
            const run = await cucumberWorker.runtime
              .runScenario(gherkin.document, pickleAt(line), { signal })
              .catch((error: unknown) => {
                // A bug of the runtime's (a run's own failures are its results).
                throw shownError(error);
              });
            const outcome = outcomeOf(run, {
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
          },
        );
      },
    };
  };
