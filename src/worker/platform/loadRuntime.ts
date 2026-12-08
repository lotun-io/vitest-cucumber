// A feature file's runtime, made in its host (`./host.ts`): the support code recorded as its files
// are imported, each call located, the runtime built on it; and a BeforeAll or AfterAll run's
// failures thrown. Every host's: Vitest's (the worker fixture, `../vitest/workerFixture.ts`) and
// Storybook's preview, which has no Vitest. Vitest-free (ESLint's rule for `platform/`).
import {
  buildSupportCode,
  createRuntime,
  type Run,
  type Runtime,
} from "@lotun/cucumber-runtime";
import { shownError } from "../../utils/errors.ts";
import { parseVitestTagExpression } from "../../utils/vitestTagExpression.ts";
import { thrownFor } from "../errors/serializedErrors.ts";
import { outcomeOf } from "../scenario/outcome.ts";
import {
  type Recorded,
  startRecording,
  stopRecording,
} from "../support/recording.ts";
import type { FeatureRun, Host } from "./host.ts";
import { callFramesOf, locateCalls } from "./locate.ts";

/**
 * What a feature module gives its host's runtime: its feature (its root and options: `FeatureRun`),
 * and how to import the support files; and its host.
 */
export interface FeatureSource {
  feature: FeatureRun;
  importSupport: () => Promise<void>;
  host: Host;
}

/** A feature's runtime, and each call's recorded frame by its place (a hook's error's). */
export interface LoadedRuntime {
  runtime: Runtime;
  callFrames: ReadonlyMap<string, string>;
}

/**
 * The support code, recorded as its files are imported (its host's way: cucumber's calls too, with
 * node mode's `compatibility`), each call located, and a runtime on it; each call's recorded frame
 * by its place.
 */
export const loadRuntime = async ({
  feature,
  importSupport,
  host,
}: FeatureSource): Promise<LoadedRuntime> => {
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
      ...(host.expressionOf && { expressionOf: host.expressionOf }),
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

/** Throws a BeforeAll or AfterAll run's failures (`what` failed), if it has any. */
export const throwFailure = (run: Run, what: string) => {
  const outcome = outcomeOf(run);
  if ("failures" in outcome) {
    throw thrownFor(outcome.failures, what);
  }
};
