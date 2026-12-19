// A feature file's runtime, made in its host (`./host.ts`): the support code recorded as its files
// are imported, each call located, the runtime built on it; the plugin's warnings as it's made
// (`./conventions.ts`, `./parameterTypes.ts`) shown by the host, each once. Every host's, by its
// feature runner (`./featureRunner.ts`: Vitest's worker fixture, Storybook's preview). Vitest-free
// (ESLint's rule for `platform/`).
import { createRuntime, type Runtime } from "@lotun/cucumber-runtime";
import { pluginMessage } from "../../utils/errors.ts";
import { shownError } from "../errors/shownError.ts";
import {
  type Recorded,
  startRecording,
  stopRecording,
} from "../support/recording.ts";
import { pluginRuntimeOptions } from "./conventions.ts";
import type { FeatureRun, Host } from "./host.ts";
import { callFramesOf, locateCalls } from "./locate.ts";
import { withoutCucumberDuplicates } from "./parameterTypes.ts";

/**
 * What a feature module gives its host's runtime: its feature (its root and options: `FeatureRun`),
 * and how to import the support files; and its host.
 */
export interface RuntimeSource {
  feature: FeatureRun;
  importSupport: () => Promise<void>;
  host: Host;
}

/** A feature's runtime, and each call's recorded frame by its place (a hook's error's). */
export interface LoadedRuntime {
  runtime: Runtime;
  callFrames: ReadonlyMap<string, string>;
}

/** The host's warning, the plugin's message, each message once (a runtime's: once per worker). */
const warnOnce = (host: Host) => {
  const warned = new Set<string>();
  return (message: string) => {
    if (!warned.has(message)) {
      warned.add(message);
      host.warn(pluginMessage(message));
    }
  };
};

/**
 * The support code, recorded as its files are imported (cucumber's calls too, with node mode's
 * `cucumberCompatibility()`: its stand-in records them), each call located, and a runtime on them,
 * the host's settings, the plugin's conventions and settings (cucumber's settings calls the plugin
 * doesn't take ignored, warned: `./conventions.ts`; the host's own change of them; cucumber's
 * parameter types a builder's `.parameterType()` defines too dropped, warned:
 * `./parameterTypes.ts`); each call's recorded frame by its place.
 */
export const loadRuntime = async ({
  feature,
  importSupport,
  host,
}: RuntimeSource): Promise<LoadedRuntime> => {
  const { cwd, options } = feature;
  startRecording();
  let recorded: Recorded;
  try {
    await importSupport();
  } finally {
    recorded = stopRecording();
  }
  try {
    const warn = warnOnce(host);
    const calls = withoutCucumberDuplicates(
      await locateCalls(recorded, host.locate(cwd)),
      warn,
    );
    const runtime = createRuntime({
      calls,
      options,
      environment: host.environment,
      ...pluginRuntimeOptions(warn, host.conventions),
    });
    return { runtime, callFrames: callFramesOf(calls) };
  } catch (error) {
    // `defineSupport` called twice, a call the runtime refuses: its error, made the plugin's.
    throw shownError(error);
  }
};
