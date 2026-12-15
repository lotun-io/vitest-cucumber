// The worker fixture: the support code loaded and the BeforeAll hooks run once per worker, as its
// first feature file with a test to run starts (`isolate: false` runs many files in one worker,
// whose support files Node imports once); their error thrown by each file's `beforeAll`, so it's
// the file's (BeforeAll failed: every file fails without running its scenarios, as cucumber skips
// them). The AfterAll hooks: with `isolate` (a worker runs one file), in that file's own
// `afterAll`, their error the file's; else at the fixture's cleanup (the worker's end), where
// Vitest reports one error. A timeout of the file's `beforeAll` or `afterAll` is reported at the
// hook running then (`./runHookTimeouts.ts`). Collecting (`vitest list`) runs none of it. Every
// host Vitest runs (a page is a worker: with `isolate`, one per file); what differs is its host's
// (`../platform/host.ts`), the runtime made the same in every host (`../platform/loadRuntime.ts`).
import type { Run, Runtime } from "@lotun/cucumber-runtime";
import { inject, test } from "vitest";
import type {} from "../../types/providedContext.ts";
import { isPluginError, pluginError } from "../../utils/errors.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import {
  loadRuntime,
  type LoadedRuntime,
  type RuntimeSource,
} from "../platform/loadRuntime.ts";
import { outcomeOf } from "../scenario/outcome.ts";
import { timersError } from "./realTimers.ts";
import { atRunHooks, type RunHookSource } from "./runHookTimeouts.ts";

/**
 * The worker's state: the last feature file's source, whether AfterAll ran (once per worker), what
 * tells a run hook's place once the runtime is loaded (`./runHookTimeouts.ts`).
 */
const worker: {
  source?: RuntimeSource;
  afterAllRan?: boolean;
  runHooks?: RunHookSource;
} = {};

/**
 * The feature's runtime (`../platform/loadRuntime.ts`), unless a setup file left the timers fake
 * before the plugin's saved the real ones. The plugin's error as it loads (`defineSupport` called
 * twice, a call the runtime refuses) thrown as a run's failures are (`thrownFor`: a list's head
 * kept, Vitest's runner keeping a thrown AggregateError's members only); a support file's own, as
 * it is.
 */
const loadedRuntime = (source: RuntimeSource): Promise<LoadedRuntime> => {
  if (timersError) {
    throw timersError;
  }
  return loadRuntime(source).catch((error: unknown) => {
    throw isPluginError(error)
      ? thrownFor([{ value: error }], "the support code")
      : error;
  });
};

/** The worker fixture's value: the runtime, the BeforeAll hooks' run, each call's recorded frame. */
export interface CucumberWorker {
  runtime: Runtime;
  beforeAll: Run;
  callFrames: ReadonlyMap<string, string>;
}

/** Throws a BeforeAll or AfterAll run's failures (`what` failed), if it has any. */
const throwFailure = (run: Run, what: string) => {
  const outcome = outcomeOf(run);
  if ("failures" in outcome) {
    throw thrownFor(outcome.failures, what);
  }
};

/** Runs the AfterAll hooks, unless they ran. */
const runAfterAll = async (runtime: Runtime) => {
  if (worker.afterAllRan) {
    return;
  }
  worker.afterAllRan = true;
  throwFailure(await runtime.afterAll(), "AfterAll failed");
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
    const { runtime, callFrames } = await loadedRuntime(source);
    worker.runHooks = {
      running: () => runtime.currentDefinition(),
      root: source.feature.cwd.replace(/\/$/, ""),
      callFrames,
    };
    const beforeAll = await runtime.beforeAll();
    onCleanup(() => runAfterAll(runtime));
    return { runtime, beforeAll, callFrames };
  },
);

/**
 * Hooks a feature file up to the worker fixture: its `beforeAll` fails with the support code's error
 * if it couldn't load, or with the BeforeAll hooks'; with `isolate`, its `afterAll` runs the
 * AfterAll hooks. Only `beforeAll` uses the fixture: Vitest sets up a fixture whose setup threw
 * again for each hook using it, so an `afterAll` using it would fail the file a second time. Both
 * report a timeout at the run hook running (`atRunHooks`). Gives back the fixture's value as the
 * file's `beforeAll` got it (`current()`: for a test that doesn't use the fixture itself, a host's
 * own).
 */
export const useWorkerFixture = (source: RuntimeSource) => {
  worker.source = source;
  let cucumber: CucumberWorker | undefined;
  const runHooks = () => worker.runHooks;
  atRunHooks(() => {
    featureTest.beforeAll(({ cucumberWorker }) => {
      cucumber = cucumberWorker;
      throwFailure(cucumberWorker.beforeAll, "BeforeAll failed");
    });
  }, runHooks);
  if (inject("vitestCucumber").isolate) {
    atRunHooks(() => {
      featureTest.afterAll(async () => {
        if (cucumber) {
          await runAfterAll(cucumber.runtime);
        }
      });
    }, runHooks);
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
