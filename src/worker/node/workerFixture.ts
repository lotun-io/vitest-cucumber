// The worker fixture: the support code loaded and the BeforeAll hooks run once per worker, as its
// first feature file with a test to run starts (`isolate: false` runs many files in one worker,
// whose support files Node imports once); their error thrown by each file's `beforeAll`, so it's
// the file's (BeforeAll failed: every file fails without running its scenarios, as cucumber skips
// them). The AfterAll hooks: with `isolate` (a worker runs one file), in that file's own
// `afterAll`, their error the file's; else at the fixture's cleanup (the worker's end), where
// Vitest reports one error. Collecting (`vitest list`) runs none of it.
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
import { startRecording, stopRecording } from "../support/recording.ts";
import { withCucumberSupport } from "./cucumberSupport.ts";
import { nodeEnvironment } from "./environment.ts";

/** What a feature module gives the worker: its feature, and how to import the support files. */
export interface FeatureSource {
  feature: Feature;
  importSupport: () => Promise<void>;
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
 * The support code, recorded as its files are imported (cucumber's calls too, with
 * `compatibility`), and a runtime on it.
 */
const loadRuntime = async ({
  feature: { cwd, options },
  importSupport,
}: FeatureSource): Promise<Runtime> => {
  startRecording(cwd);
  let calls;
  try {
    await (options.compatibility.includes("@cucumber/cucumber")
      ? withCucumberSupport(cwd, importSupport)
      : importSupport());
  } finally {
    calls = stopRecording();
  }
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
  return createRuntime({
    support,
    options,
    environment: nodeEnvironment,
    // Snippets as the plugin's API writes a step (`(world, …) => …`).
    snippets: "@lotun",
    // Cucumber's code's tables cucumber's own class (`instanceof` with the one it imports).
    dataTables: options.compatibility.includes("@cucumber/cucumber")
      ? { "@cucumber": (await import("@cucumber/cucumber")).DataTable }
      : {},
    // A World's `attach`, `log` and `link` make nothing: the plugin reads no messages, a project
    // annotates its Vitest tests itself.
    attachments: false,
  });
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
    const runtime = await loadRuntime(source);
    const beforeAll = await runtime.beforeAll();
    onCleanup(() => runAfterAll(runtime));
    return { runtime, beforeAll };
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
