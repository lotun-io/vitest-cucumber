// The worker's unit tests' runs: a feature's first scenario run by the runtime on recorded support
// calls, its Gherkin from main's plan (`../../core/feature/plan.ts`), as a feature module carries it.
import { IdGenerator } from "@cucumber/messages";
import {
  createRuntime,
  type RunOptions,
  type ScenarioControl,
  type SupportCall,
} from "@lotun/cucumber-runtime";
import { planOf } from "../../core/feature/plan.ts";
import { pluginRuntimeOptions } from "../platform/conventions.ts";

/** The feature file the runs are of. */
export const uri = "features/cart.feature";

/** The support file the calls are in. */
export const supportFile = "features/steps.ts";

/** A support call at `line` of the support file: its code takes the World first. */
export const call = (
  method: string,
  line: number,
  ...args: unknown[]
): SupportCall => ({
  method,
  args,
  location: { uri: supportFile, line, column: 1 },
  convention: "@lotun/vitest-cucumber",
});

/**
 * A support call at `line` as `cucumberCompatibility()` records it (cucumber's convention: a hook's
 * `name` taken, which ours doesn't take).
 */
export const cucumberCall = (
  method: string,
  line: number,
  ...args: unknown[]
): SupportCall => ({
  ...call(method, line, ...args),
  convention: "@cucumber/cucumber",
});

/** A runtime of `calls`, as the plugin makes one, its ids counted from 0. */
export const runtimeOf = (
  calls: SupportCall[],
  options: Partial<RunOptions> = {},
) =>
  createRuntime({
    calls,
    options,
    newId: IdGenerator.incrementing(),
    ...pluginRuntimeOptions(() => undefined),
  });

/** The run of the first scenario of the feature `source`, on `calls`. */
export const scenarioRun = (
  source: string,
  calls: SupportCall[],
  options: Partial<RunOptions> = {},
  control: ScenarioControl = {},
) => {
  const { gherkin } = planOf(source, uri, "en");
  const pickle = gherkin?.pickles[0];
  if (!gherkin || !pickle) {
    throw new Error(`no scenario in:\n${source}`);
  }
  return runtimeOf(calls, options).runScenario({
    gherkinDocument: gherkin.document,
    pickle,
    ...control,
  });
};
