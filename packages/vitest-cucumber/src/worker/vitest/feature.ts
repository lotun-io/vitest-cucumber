// A feature file's tests in a host Vitest runs (node mode's worker, browser mode's page:
// `../platform/host.ts`):
// the feature module calls its host's `feature()` (`featureRuntime`'s, `../node/feature.ts`,
// `../browser/feature.ts`), then the calls it gives back (`../../core/feature/featureModule.ts`).
// The support code and the BeforeAll and AfterAll hooks are the worker fixture's
// (`./workerFixture.ts`); each scenario's test runs its pickle (`@lotun/cucumber-runtime`) with its
// Gherkin tags. A host whose tests are another's (Storybook's story tests: a story's play running
// the scenario) declares them itself and gives each one's body to `hostTest`, which runs the scenario
// (`runScenario`) and has what the host does around it timed (`timed`). Vitest
// times none of the tests declared here (`timeout: 0`): the runtime does, each function by the
// scenario's limits (`./limits.ts`), so what cleans up runs after a timeout, inside the test; Vitest's
// abort is then a cancel's alone (a bail, a cancelled run). Vitest skips the test at once, its later
// error dropped, while its body still ends (its running step, its After hooks): the file's
// `afterEach` waits for it and throws its error again, for Vitest to show (none if the cancel alone
// failed it: the test stays skipped).
// A scenario runs on the worker's feature runner (`../platform/featureRunner.ts`: its pickle, its outcome);
// its failures thrown here, as Vitest's hosts throw them (copies). Vitest's hosts only (a worker,
// Vitest's page).
import type { Around, ScenarioInfo } from "@lotun/cucumber-runtime";
import { afterEach, describe, inject, type TestContext } from "vitest";
import type { Feature } from "../../types/feature.ts";
import type { Host } from "../platform/host.ts";
import type { ImportSupport } from "../platform/loadRuntime.ts";
import { callDeadlines } from "./callDeadline.ts";
import { checkDefaults, scenarioTimeouts, withTagTimeouts } from "./limits.ts";
import {
  type CucumberWorker,
  featureTest,
  throwFailure,
  useWorkerFixture,
} from "./workerFixture.ts";

/** What a test is run with, of Vitest's test context: its cancel, its skip, its tags (its suites' too). */
type RunningTest = Pick<TestContext, "signal" | "skip"> & {
  task: Pick<TestContext["task"], "tags">;
};

/** What a test's body runs its scenario with (`featureRuntime`'s `hostTest`: a story's test). */
export interface HostTest {
  /** Aborted by the test's cancel, or as one of its timed parts failed: for the host's own code. */
  signal: AbortSignal;
  /** Runs the host's own code, timed as a hook, `name` in its timeout: its failure thrown. */
  timed: (name: string, code: () => unknown) => Promise<void>;
  /**
   * Runs the scenario, or example, at Gherkin `line`, each step's and hook's code inside `around` (what
   * it does itself never timed): its failures thrown, or the test skipped.
   */
  runScenario: (line: number, around?: Around<ScenarioInfo>) => Promise<void>;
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
    /** The host, a `timeout` a Vitest tag's name too. */
    const host: Host = {
      ...own,
      conventions: (conventions) =>
        withTagTimeouts(own.conventions?.(conventions) ?? conventions),
      checkDefaults,
    };
    const worker = useWorkerFixture({ feature, importSupport, host });
    /** The running test's body, once it ended: its error, unless that's the cancel or a skip alone. */
    let running: Promise<{ error: unknown } | undefined> | undefined;

    // A test that failed has its error already. Thrown from `onTestFinished`: after an `afterEach` that
    // throws, Vitest runs no other one (a setup file's cleanup).
    afterEach(async ({ task, onTestFinished }) => {
      const late = await running;
      running = undefined;
      if (late && task.result?.state !== "fail") {
        onTestFinished(() => {
          throw late.error;
        });
      }
    }, 0);

    /**
     * Runs `body` as `test`'s, waited for whatever ends the test. Nothing runs in a test cancelled
     * already.
     */
    const runTest = async (
      cucumberWorker: CucumberWorker,
      { signal: cancel, skip, task }: RunningTest,
      body: (test: HostTest) => Promise<void>,
    ) => {
      cancel.throwIfAborted();
      const { runner, timeouts } = cucumberWorker;
      const limits = scenarioTimeouts(timeouts, task.tags ?? []);
      /** Aborted as a timed part failed: nothing of the test starts after it. */
      const over = new AbortController();
      const signal = AbortSignal.any([cancel, over.signal]);
      /** What Vitest's `skip` threw: no error of the test's. */
      const skips = new Set<unknown>();
      const ended = body({
        signal,
        timed: async (name, code) => {
          signal.throwIfAborted();
          const { control, end } = callDeadlines();
          try {
            await runner.runHostCode({
              name,
              code,
              timeouts: limits,
              signal: cancel,
              ...control,
            });
          } catch (error) {
            over.abort(error);
            throw error;
          } finally {
            end();
          }
        },
        runScenario: async (line, around) => {
          signal.throwIfAborted();
          const { control, end } = callDeadlines();
          const outcome = await runner
            .runScenario(feature, line, {
              around,
              signal,
              colors: inject("vitestCucumber").colors,
              timeouts: limits,
              ...control,
            })
            .finally(end);
          throwFailure(outcome, "the scenario failed");
          if ("cancelled" in outcome) {
            throw signal.reason;
          }
          if ("skip" in outcome) {
            try {
              skip(outcome.skip);
            } catch (error) {
              skips.add(error);
              throw error;
            }
          }
        },
      });
      running = ended.then(
        () => undefined,
        (error: unknown) =>
          error === cancel.reason || skips.has(error) ? undefined : { error },
      );
      return ended;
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
            runTest(cucumberWorker, { skip, signal, task }, (test) =>
              test.runScenario(line),
            ),
        );
      },
      /**
       * Runs `body` as the running test's (one the host declared: the worker fixture set up by the file's
       * `beforeAll`), with what runs its scenario and times what the host does around it.
       */
      hostTest: (test: RunningTest, body: (test: HostTest) => Promise<void>) =>
        runTest(worker.current(), test, body),
    };
  };
