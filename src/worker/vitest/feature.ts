// A feature file's tests in a host Vitest runs (node mode's worker, browser mode's page:
// `../platform/host.ts`):
// the feature module calls its host's `feature()` (`featureRuntime`'s, `../node/feature.ts`,
// `../browser/feature.ts`), then the calls it gives back (`../../core/feature/featureModule.ts`).
// The support code and the BeforeAll and AfterAll hooks are the worker fixture's
// (`./workerFixture.ts`); each scenario's test runs its pickle (`@lotun/cucumber-runtime`) with its
// Gherkin tags. A host whose tests are another's (Storybook's story tests: the addon's, a story's
// play running the scenario) declares them itself and runs a scenario in its test with
// `runScenario`, giving the runtime what it wraps the scenario's code in (its `around`), what it does
// itself timed by `parts` (`./hostParts.ts`). Vitest
// times none of the tests declared here (`timeout: 0`): the runtime does, each function by the
// scenario's limits (`./limits.ts`), so what cleans up runs after a timeout, inside the test; Vitest's
// abort is then a cancel's alone (a bail, a cancelled run): Vitest ends the test at once, and the
// file's `afterEach` waits for the scenario, whose After hooks still run, before anything else does.
// A scenario
// runs on the worker's feature runner (`../platform/featureRunner.ts`: its pickle, its outcome);
// its failures thrown here, as Vitest's hosts throw them (copies). Vitest's hosts only (a worker,
// Vitest's page).
import type { Around, ScenarioInfo } from "@lotun/cucumber-runtime";
import { afterEach, describe, inject, type TestContext } from "vitest";
import type { Feature } from "../../types/feature.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import type { Host } from "../platform/host.ts";
import type { ImportSupport } from "../platform/loadRuntime.ts";
import { callDeadlines } from "./callDeadline.ts";
import { hostParts } from "./hostParts.ts";
import { scenarioTimeouts, withTagTimeouts } from "./limits.ts";
import {
  type CucumberWorker,
  featureTest,
  useWorkerFixture,
} from "./workerFixture.ts";

/**
 * A scenario's run in its test: its test's tags and how it ends the test, as Vitest's test context
 * gives them (`task.tags`, `signal`, `skip`), and what the host wraps its code in (the runtime's `runScenario` options).
 */
export interface ScenarioRunOptions {
  /** The test's tags, its suites' too: one's `timeout` is the scenario's. */
  tags: readonly string[];
  /** Vitest's abort (a bail, a cancelled run). */
  signal: AbortSignal;
  /** Skips the test, with a note. */
  skip: (note?: string) => never;
  /** Runs each step's and hook's code inside the host's own. */
  around?: Around<ScenarioInfo>;
}

/** A host's `feature()`, which a feature module calls. */
export const featureRuntime =
  (own: Host) =>
  ({
    feature,
    importSupport,
  }: {
    feature: Feature;
    /** Imports the support files, in order. */
    importSupport: ImportSupport;
  }) => {
    /** The host, a definition's `timeout` a Vitest tag's name too. */
    const host: Host = {
      ...own,
      conventions: (conventions) =>
        withTagTimeouts(own.conventions?.(conventions) ?? conventions),
    };
    const worker = useWorkerFixture({ feature, importSupport, host });
    /** The test's scenario, which a cancel leaves running: its cleanup is waited for. */
    let running: Promise<unknown> | undefined;
    afterEach(async () => {
      await running?.catch(() => undefined);
      running = undefined;
    }, 0);

    /**
     * Runs the scenario at Gherkin `line` on `cucumberWorker`'s runner, in its test, inside the
     * host's `around`: throws its failures, or skips the test.
     */
    const run = async (
      cucumberWorker: CucumberWorker,
      line: number,
      { skip, tags, ...options }: ScenarioRunOptions,
    ) => {
      const { runner, timeouts } = cucumberWorker;
      const { colors } = inject("vitestCucumber");
      const { control, end } = callDeadlines();
      const ran = runner
        .runScenario(feature, line, {
          ...options,
          colors,
          timeouts: scenarioTimeouts(timeouts, tags),
          ...control,
        })
        .finally(end);
      running = ran;
      const outcome = await ran;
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
          { tags, concurrent: false, timeout: 0 },
          ({ cucumberWorker, skip, signal, task }) =>
            run(cucumberWorker, line, {
              tags: task.tags ?? [],
              signal,
              skip,
            }),
        );
      },
      /**
       * Runs the scenario, or example, at Gherkin `line` in the running test (one the host declared:
       * the worker fixture set up by the file's `beforeAll`), inside `options`' `around`: throws its
       * failures, or skips it.
       */
      runScenario: (line: number, options: ScenarioRunOptions) =>
        run(worker.current(), line, options),
      /** What the host does around the scenario in `test` (one it declared), timed: its parts. */
      parts: ({ signal, task }: Pick<TestContext, "signal" | "task">) =>
        hostParts({
          limits: scenarioTimeouts(worker.current().timeouts, task.tags ?? []),
          signal,
        }),
    };
  };
