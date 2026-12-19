// The worker fixture: the support code loaded and the BeforeAll hooks run once per worker, as its
// first feature file with a test to run starts (`isolate: false` runs many files in one worker,
// whose support files Node imports once); their error thrown by each file's `beforeAll`, so it's
// the file's (BeforeAll failed: every file fails without running its scenarios, as cucumber skips
// them). The AfterAll hooks: with `isolate` (a worker runs one file), in that file's own
// `afterAll`, their error the file's; else at the fixture's cleanup (the worker's end), where
// Vitest reports one error. The file's `beforeAll` (the fixture's setup) and `afterAll` are timed
// by the plugin, at the hook running then (`./runHookTimeouts.ts`). Collecting (`vitest list`) runs none of it. Every
// host Vitest runs (a page is a worker: with `isolate`, one per file); what differs is its host's
// (`../platform/host.ts`). The support code loaded, BeforeAll and AfterAll run by the worker's
// feature runner (`../platform/featureRunner.ts`, every host's), made at the fixture's first setup:
// its load kept, failed too, so a fixture set up again after it threw (Vitest does, for the next
// file's `beforeAll`) fails with the same error, the support files not imported again (they'd
// record nothing: a runtime of no steps).
import type { Runtime } from "@lotun/cucumber-runtime";
import { inject, test } from "vitest";
import type {} from "../../types/providedContext.ts";
import { isPluginError, pluginError } from "../../utils/errors.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import {
  createFeatureRunner,
  type FeatureRunner,
} from "../platform/featureRunner.ts";
import type { LoadedRuntime, RuntimeSource } from "../platform/loadRuntime.ts";
import type { RunOutcome } from "../scenario/outcome.ts";
import { timersError } from "./realTimers.ts";
import { type RunHookSource, withinHookTimeout } from "./runHookTimeouts.ts";

/**
 * The worker's state: the last feature file's source, its feature runner (made at the fixture's
 * first setup, from the source then), what tells a run hook's place once the runtime is loaded
 * (`./runHookTimeouts.ts`).
 */
const worker: {
  source?: RuntimeSource;
  runner?: FeatureRunner;
  runHooks?: RunHookSource;
} = {};

/** What tells the running run hook's place, once the runtime is loaded. */
const runHooks = () => worker.runHooks;

/** The worker's feature runner, on the last feature file's source (its host, its support code). */
const runnerOf = (source: RuntimeSource) =>
  (worker.runner ??= createFeatureRunner({
    host: source.host,
    support: () =>
      Promise.resolve({
        run: source.feature,
        importSupport: source.importSupport,
      }),
  }));

/**
 * The feature's runtime (the runner's, loaded once), unless a setup file left the timers fake
 * before the plugin's saved the real ones. The plugin's error as it loads (`defineSupport` called
 * twice, a call the runtime refuses) thrown as a run's failures are (`thrownFor`: a list's head
 * kept, Vitest's runner keeping a thrown AggregateError's members only); a support file's own, as
 * it is.
 */
const loadedRuntime = (runner: FeatureRunner): Promise<LoadedRuntime> => {
  if (timersError) {
    throw timersError;
  }
  return runner.load().catch((error: unknown) => {
    throw isPluginError(error)
      ? thrownFor([{ value: error }], "the support code")
      : error;
  });
};

/**
 * The worker fixture's value: its feature runner, the runtime, the BeforeAll hooks' outcome, each
 * call's recorded frame.
 */
export interface CucumberWorker {
  runner: FeatureRunner;
  runtime: Runtime;
  beforeAll: RunOutcome;
  callFrames: ReadonlyMap<string, string>;
}

/** Throws a BeforeAll or AfterAll run's failures (`what` failed), if it has any. */
const throwFailure = (outcome: RunOutcome | undefined, what: string) => {
  if (outcome && "failures" in outcome) {
    throw thrownFor(outcome.failures, what);
  }
};

/** Runs the AfterAll hooks, unless they ran (the runner runs them once after BeforeAll). */
const runAfterAll = async (runner: FeatureRunner) => {
  throwFailure(await runner.afterAll(), "AfterAll failed");
};

/** Vitest's `test`, extended with the worker fixture (`cucumberWorker`). */
export const featureTest = test.extend(
  "cucumberWorker",
  { scope: "worker" },
  async ({}, { onCleanup }): Promise<CucumberWorker> => {
    const { source } = worker;
    if (!source) {
      throw pluginError("the worker has no feature file", { internal: true });
    }
    const runner = runnerOf(source);
    return withinHookTimeout(async () => {
      const { runtime, callFrames } = await loadedRuntime(runner);
      worker.runHooks = {
        running: () => runtime.currentDefinition(),
        root: source.feature.cwd.replace(/\/$/, ""),
        callFrames,
      };
      const beforeAll = await runner.beforeAll();
      onCleanup(() => runAfterAll(runner));
      return { runner, runtime, beforeAll, callFrames };
    }, runHooks);
  },
);

/**
 * Hooks a feature file up to the worker fixture: its `beforeAll` fails with the support code's error
 * if it couldn't load, or with the BeforeAll hooks'; with `isolate`, its `afterAll` runs the
 * AfterAll hooks. Only `beforeAll` uses the fixture: Vitest sets up a fixture whose setup threw
 * again for each hook using it, so an `afterAll` using it would fail the file a second time. Both
 * have Vitest's timeout off (`0`): the plugin times the fixture's setup and the `afterAll`'s work
 * (`withinHookTimeout`), its error at the run hook running. Gives back the fixture's value as the
 * file's `beforeAll` got it (`current()`: for a test that doesn't use the fixture itself, a host's
 * own).
 */
export const useWorkerFixture = (source: RuntimeSource) => {
  worker.source = source;
  let cucumber: CucumberWorker | undefined;
  featureTest.beforeAll(({ cucumberWorker }) => {
    cucumber = cucumberWorker;
    throwFailure(cucumberWorker.beforeAll, "BeforeAll failed");
  }, 0);
  if (inject("vitestCucumber").isolate) {
    featureTest.afterAll(
      () =>
        withinHookTimeout(async () => {
          if (cucumber) {
            await runAfterAll(cucumber.runner);
          }
        }, runHooks),
      0,
    );
  }
  return {
    current: () => {
      if (!cucumber) {
        throw pluginError("a scenario ran before its file's beforeAll", {
          internal: true,
        });
      }
      return cucumber;
    },
  };
};
