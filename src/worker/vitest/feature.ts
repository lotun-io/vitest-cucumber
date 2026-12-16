// A feature file's tests in a host Vitest runs (node mode's worker, browser mode's page:
// `../platform/host.ts`):
// the feature module calls its host's `feature()` (`featureRuntime`'s, `../node/feature.ts`,
// `../browser/feature.ts`), then the calls it gives back (`../../core/feature/featureModule.ts`).
// The support code and the BeforeAll and AfterAll hooks are the worker fixture's
// (`./workerFixture.ts`); each scenario's test runs its pickle (`@lotun/cucumber-runtime`) with its
// Gherkin tags. A host whose tests are another's (Storybook's story tests: the addon's, a story's
// play running the scenario) declares them itself and runs a scenario in its test with
// `runScenario`, giving the runtime what it wraps the scenario's code in (its arounds). A scenario
// that times out is reported at the step or hook it was running (`./timeoutFrames.ts`). A scenario
// runs on the worker's feature runner (`../platform/featureRunner.ts`: its pickle, its outcome);
// its failures thrown here, as Vitest's hosts throw them (copies). Vitest's hosts only (a worker,
// Vitest's page).
import type {
  Around,
  CaseHookInfo,
  StepHookInfo,
  StepInfo,
} from "@lotun/cucumber-runtime";
import { describe, inject } from "vitest";
import type { Feature } from "../../types/feature.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import type { Host } from "../platform/host.ts";
import { timeoutFrames } from "./timeoutFrames.ts";
import {
  type CucumberWorker,
  featureTest,
  useWorkerFixture,
} from "./workerFixture.ts";

/**
 * A scenario's run in its test: how it ends the test, as Vitest's test context gives it (`signal`,
 * `skip`), and what the host wraps its code in (the runtime's `runScenario` options).
 */
export interface ScenarioRunOptions {
  /** Vitest's abort (its timeout, a bail, a cancelled run). */
  signal: AbortSignal;
  /** Skips the test, with a note. */
  skip: (note?: string) => never;
  /** Runs each Gherkin step's code inside the host's own. */
  aroundStep?: Around<StepInfo>;
  /** Runs each Before or After hook's code inside the host's own. */
  aroundCaseHook?: Around<CaseHookInfo>;
  /** Runs each BeforeStep or AfterStep hook's code inside the host's own. */
  aroundStepHook?: Around<StepHookInfo>;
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

    /**
     * Runs the scenario at Gherkin `line` on `cucumberWorker`'s runner, in its test, inside the
     * host's arounds: throws its failures, or skips the test.
     */
    const run = async (
      cucumberWorker: CucumberWorker,
      line: number,
      { skip, ...options }: ScenarioRunOptions,
    ) => {
      const { runner, runtime, callFrames } = cucumberWorker;
      const { colors } = inject("vitestCucumber");
      const stopTimeoutFrames = timeoutFrames(
        options.signal,
        () => runtime.currentDefinition(),
        { root, uri, callFrames, document: gherkin.document },
      );
      // Vitest's abort (its timeout, a bail, a cancelled run): the running step or Before hook
      // fails at once, the After hooks still run, nothing waits for its code (Vitest doesn't).
      const outcome = await runner
        .runScenario(feature, line, { ...options, colors })
        .finally(stopTimeoutFrames);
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
       * the worker fixture set up by the file's `beforeAll`), inside `options`' arounds: throws its
       * failures, or skips it.
       */
      runScenario: (line: number, options: ScenarioRunOptions) =>
        run(worker.current(), line, options),
    };
  };
