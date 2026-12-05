// The worker fixture: the support code loaded and the BeforeAll hooks run once per worker, as its
// first feature file with a test to run starts (`isolate: false` runs many files in one worker,
// whose support files Node imports once); their error thrown by each file's `beforeAll`, so it's
// the file's (BeforeAll failed: every file fails without running its scenarios, as cucumber skips
// them). The AfterAll hooks: with `isolate` (a worker runs one file), in that file's own
// `afterAll`, their error the file's; else at the fixture's cleanup (the worker's end), where
// Vitest reports one error. Collecting (`vitest list`) runs none of it. Every host's (a page is a
// worker: with `isolate`, one per file); what differs is its host's (`./host.ts`).
import {
  buildSupportCode,
  createRuntime,
  type Run,
  type Runtime,
} from "@lotun/cucumber-runtime";
import { inject, test } from "vitest";
import type { Feature } from "../../types/feature.ts";
import type {} from "../../types/providedContext.ts";
import { pluginError, shownError } from "../../utils/errors.ts";
import { parseVitestTagExpression } from "../../utils/vitestTagExpression.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import { outcomeOf } from "../scenario/outcome.ts";
import {
  type Recorded,
  startRecording,
  stopRecording,
} from "../support/recording.ts";
import type { Host } from "./host.ts";
import { callFramesOf, locateCalls } from "./locate.ts";
import { timersError } from "./realTimers.ts";

/**
 * What a feature module gives the worker: its feature, and how to import the support files; and
 * its host's.
 */
export interface FeatureSource {
  feature: Feature;
  importSupport: () => Promise<void>;
  host: Host;
}

/** The worker's state: the last feature file's source, whether AfterAll ran (once per worker). */
const worker: { source?: FeatureSource; afterAllRan?: boolean } = {};

/** Throws a BeforeAll or AfterAll run's failures, if it has any. */
const throwFailure = (run: Run, what: string) => {
  const outcome = outcomeOf(run);
  if ("failures" in outcome) {
    throw thrownFor(outcome.failures, what);
  }
};

/**
 * The support code, recorded as its files are imported (its host's way: cucumber's calls too, with
 * node mode's `compatibility`), each call located, and a runtime on it; each call's recorded frame
 * by its place (a hook's error's).
 */
const loadRuntime = async ({
  feature,
  importSupport,
  host,
}: FeatureSource): Promise<{
  runtime: Runtime;
  callFrames: ReadonlyMap<string, string>;
}> => {
  if (timersError) {
    throw timersError;
  }
  const { cwd, options } = feature;
  startRecording();
  let recorded: Recorded;
  try {
    await host.loadSupport(feature, importSupport);
  } finally {
    recorded = stopRecording();
  }
  const calls = await locateCalls(recorded, host.locate(cwd));
  let support;
  try {
    support = buildSupportCode(calls, {
      // `@lotun/vitest-cucumber`'s hooks: Vitest's tag expressions.
      compileTags: { "@lotun": parseVitestTagExpression },
    });
  } catch (error) {
    // A call it refuses: the runtime's error, the plugin's (at the call).
    throw shownError(error);
  }
  const runtime = createRuntime({
    support,
    options,
    environment: host.environment,
    // Snippets as the plugin's API writes a step (`(world, …) => …`).
    snippets: "@lotun",
    dataTables: await host.dataTables(feature),
    // A World's `attach`, `log` and `link` make nothing: the plugin reads no messages, a project
    // annotates its Vitest tests itself.
    attachments: false,
  });
  return { runtime, callFrames: callFramesOf(calls) };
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
  async ({}, { onCleanup }) => {
    const { source } = worker;
    if (!source) {
      throw pluginError("the worker has no feature file", { internal: true });
    }
    const { runtime, callFrames } = await loadRuntime(source);
    const beforeAll = await runtime.beforeAll();
    onCleanup(() => runAfterAll(runtime));
    return { runtime, beforeAll, callFrames };
  },
);

/**
 * Hooks a feature file up to the worker fixture: its `beforeAll` fails with the support code's error
 * if it couldn't load, or with the BeforeAll hooks'; with `isolate`, its `afterAll` runs the
 * AfterAll hooks. Only `beforeAll` uses the fixture: Vitest sets up a fixture whose setup threw
 * again for each hook using it, so an `afterAll` using it would fail the file a second time.
 */
export const useWorkerFixture = (source: FeatureSource) => {
  worker.source = source;
  let runtime: Runtime | undefined;
  featureTest.beforeAll(({ cucumberWorker }) => {
    runtime = cucumberWorker.runtime;
    throwFailure(cucumberWorker.beforeAll, "BeforeAll failed");
  });
  if (inject("vitestCucumber").isolate) {
    featureTest.afterAll(async () => {
      if (runtime) {
        await runAfterAll(runtime);
      }
    });
  }
};
