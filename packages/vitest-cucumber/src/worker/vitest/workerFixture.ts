// The worker fixture: the support code loaded and the BeforeAll hooks run once per worker, as its
// first feature file with a test to run starts (`isolate: false` runs many files in one worker,
// whose support files Node imports once); their error thrown by each file's `beforeAll`, so it's
// the file's (BeforeAll failed: every file fails without running its scenarios, as cucumber skips
// them). The AfterAll hooks: with `isolate` (a worker runs one file), in that file's own
// `afterAll`, their error the file's; else at the fixture's cleanup (the worker's end),
// whose error Vitest loses until vitest-dev/vitest#11763. Vitest times neither the file's `beforeAll` (the fixture's setup) nor its
// `afterAll` (declared with `0`): the runtime times each hook and the context's maker
// (`./limits.ts`), at the cleanup too, and the support code's loading is timed here, by Vitest's
// `hookTimeout`, its error at the file that was loading. Collecting (`vitest list`) runs none of it. Every
// host Vitest runs (a page is a worker: with `isolate`, one per file); what differs is its host's
// (`../platform/host.ts`). The support code loaded, BeforeAll and AfterAll run by the worker's
// feature runner (`../platform/featureRunner.ts`, every host's), made at the fixture's first setup:
// its load kept, failed too, so a fixture set up again after it threw (Vitest does, for the next
// file's `beforeAll`) fails with the same error, the support files not imported again (they'd
// record nothing: a runtime of no steps). Vitest's hosts only.
import { inject, test } from "vitest";
import type { DefaultTimeouts } from "../../types/api.ts";
import type {} from "../../types/providedContext.ts";
import { isPluginError, pluginError } from "../../utils/errors.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import {
  createFeatureRunner,
  type FeatureRunner,
} from "../platform/featureRunner.ts";
import type { LoadedRuntime, RuntimeSource } from "../platform/loadRuntime.ts";
import type { RunOutcome } from "../scenario/outcome.ts";
import { timeoutErrorAt } from "../scenario/timeoutError.ts";
import { callDeadlines } from "./callDeadline.ts";
import { globalTimeouts, hookTimeout, readVitestConfig } from "./limits.ts";
import { realTimers, timersError } from "./realTimers.ts";

/**
 * The worker's state: the last feature file's source, its feature runner (made at the fixture's
 * first setup, from the source then).
 */
const worker: { source?: RuntimeSource; runner?: FeatureRunner } = {};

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
  /** The support file whose import started last. */
  let file: string | undefined;
  const loaded = runner
    .load((starting) => {
      file = starting;
    })
    .catch((error: unknown) => {
      throw isPluginError(error)
        ? thrownFor([{ value: error }], "the support code")
        : error;
    });
  const timeout = hookTimeout();
  if (!(timeout > 0) || !Number.isFinite(timeout)) {
    return loaded;
  }
  // The load goes on, as Vitest's own timed out hooks do.
  return new Promise((resolve, reject) => {
    const timer = realTimers.setTimeout(() => {
      reject(
        timeoutErrorAt(
          `Hook timed out in ${String(timeout)}ms.\nThe support code was still loading, if it takes long configure its limit with "hookTimeout".`,
          file === undefined ? [] : [{ file, line: 1, column: 1 }],
        ),
      );
    }, timeout);
    loaded.then(resolve, reject).finally(() => {
      realTimers.clearTimeout(timer);
    });
  });
};

/**
 * The worker fixture's value: its feature runner, the BeforeAll hooks' outcome, the project's
 * default timeouts.
 */
export interface CucumberWorker {
  runner: FeatureRunner;
  beforeAll: RunOutcome;
  timeouts: DefaultTimeouts;
}

/** Throws a run's failures (`what`: what failed), if it has any. */
export const throwFailure = (outcome: RunOutcome | undefined, what: string) => {
  if (outcome && "failures" in outcome) {
    throw thrownFor(outcome.failures, what);
  }
};

/** Runs the BeforeAll or AfterAll hooks, each inside its limit. */
const runGlobalHooks = (
  runner: FeatureRunner,
  kind: "beforeAll" | "afterAll",
  timeouts: DefaultTimeouts,
) => {
  const { control, end } = callDeadlines();
  return runner[kind]({
    timeouts: globalTimeouts(timeouts),
    ...control,
  }).finally(end);
};

/** Runs the AfterAll hooks, unless they ran (the runner runs them once after BeforeAll). */
const runAfterAll = async (
  runner: FeatureRunner,
  timeouts: DefaultTimeouts,
) => {
  throwFailure(
    await runGlobalHooks(runner, "afterAll", timeouts),
    "AfterAll failed",
  );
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
    readVitestConfig();
    const { timeouts } = await loadedRuntime(runner);
    const beforeAll =
      (await runGlobalHooks(runner, "beforeAll", timeouts)) ?? {};
    onCleanup(() => runAfterAll(runner, timeouts));
    return { runner, beforeAll, timeouts };
  },
);

/**
 * Hooks a feature file up to the worker fixture: its `beforeAll` fails with the support code's error
 * if it couldn't load, or with the BeforeAll hooks'; with `isolate`, its `afterAll` runs the
 * AfterAll hooks. Only `beforeAll` uses the fixture: Vitest sets up a fixture whose setup threw
 * again for each hook using it, so an `afterAll` using it would fail the file a second time. Both
 * have Vitest's timeout off (`0`): each hook has its own limit. Vitest's config is read for each
 * file (`./limits.ts`). Gives back the fixture's value as the
 * file's `beforeAll` got it (`current()`: for a test that doesn't use the fixture itself, a host's
 * own).
 */
export const useWorkerFixture = (source: RuntimeSource) => {
  worker.source = source;
  let cucumber: CucumberWorker | undefined;
  featureTest.beforeAll(({ cucumberWorker }) => {
    cucumber = cucumberWorker;
    readVitestConfig();
    throwFailure(cucumberWorker.beforeAll, "BeforeAll failed");
  }, 0);
  if (inject("vitestCucumber").isolate) {
    featureTest.afterAll(async () => {
      if (cucumber) {
        await runAfterAll(cucumber.runner, cucumber.timeouts);
      }
    }, 0);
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
