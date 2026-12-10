// The runtime in Storybook's own preview (`storybook dev`, a static build), one per page: the
// support code loaded and the BeforeAll hooks run once, at the project's `beforeAll`
// (`./annotation.ts`) or the first story that plays, whichever comes first, their error each
// story's (a story's play runs them again: their run kept); the AfterAll hooks once after them (at
// the `beforeAll`'s cleanup: a later story runs BeforeAll again). Each scenario's run aborted by
// its story's `abortSignal` (the story torn down, remounted, or hot updated while it plays): the
// running step fails at once, the After hooks still run. Its failures thrown as they are (several in
// one AggregateError), Storybook's log of them in the scenario's console group, what no engine's
// console shows logged with it (`./consoleGroups.ts`); a skipped scenario passes, its skip a note
// (a story can't be skipped). The preview only.
import {
  type Failure,
  type Feature,
  type LoadedRuntime,
  loadRuntime,
  outcomeOf,
  pluginError,
} from "@lotun/vitest-cucumber/internal/platform";
import { packageName } from "../../utils/packageName.ts";
import { failedStep, type StoryContextLike, storyNote } from "../story.ts";
import { groupedFailure, membersLogged } from "./consoleGroups.ts";
import { previewHost } from "./host.ts";
import { previewLocate } from "./locate.ts";

/**
 * What the preview throws for a run's `failures` (`what` failed): the failure, several in an
 * AggregateError without a stack (its frames would be the addon's, where it's made).
 */
const thrownFor = (failures: readonly Failure[], what: string): unknown => {
  if (failures.length === 1) {
    return failures[0]?.value;
  }
  const error = new AggregateError(
    failures.map(({ value }) => value),
    `${what} with ${String(failures.length)} errors`,
  );
  error.stack = "";
  return error;
};

/** The page's runtime, loaded once (its support code). */
let loaded: Promise<LoadedRuntime> | undefined;
/**
 * The BeforeAll hooks' run, until AfterAll ran: what it throws, made once (each story that plays
 * throws it again).
 */
let beforeAllRun: Promise<{ thrown?: unknown }> | undefined;

/**
 * The page's runtime: its support code loaded once. The support module by a dynamic import: a
 * bundler never puts a value in its place (a static import's `support`, the placeholder's
 * `undefined`, would be inlined by the addon's build, the preset's served code never read), and
 * Vite resolves it through the preset's plugin all the same.
 */
const loadedRuntime = () =>
  (loaded ??= import("./support.ts").then(({ support }) =>
    support
      ? loadRuntime({
          feature: support.run,
          importSupport: support.importSupport,
          host: previewHost(previewLocate()),
        })
      : Promise.reject(
          pluginError(
            "the preview's support code isn't served by the addon's preset",
            { internal: true, owner: packageName },
          ),
        ),
  ));

/** Loads the support code and runs the BeforeAll hooks, unless they ran: their failures thrown. */
export const beforeAll = async () => {
  const { runtime } = await loadedRuntime();
  beforeAllRun ??= runtime.beforeAll().then((run) => {
    const outcome = outcomeOf(run);
    return "failures" in outcome
      ? { thrown: thrownFor(outcome.failures, "BeforeAll failed") }
      : {};
  });
  const run = await beforeAllRun;
  if ("thrown" in run) {
    throw run.thrown;
  }
};

/**
 * Runs the AfterAll hooks, once, if BeforeAll ran: their failures thrown (Storybook logs a cleanup's
 * error, no story's: their members logged first, `membersLogged`).
 */
export const afterAll = async () => {
  if (!beforeAllRun) {
    return;
  }
  beforeAllRun = undefined;
  const { runtime } = await loadedRuntime();
  const outcome = outcomeOf(await runtime.afterAll());
  if ("failures" in outcome) {
    throw membersLogged(thrownFor(outcome.failures, "AfterAll failed"));
  }
};

/** Runs `feature`'s scenario, or example, at Gherkin `line` in its story (`context`). */
export const runScenario = async (
  feature: Feature,
  line: number,
  context: StoryContextLike,
) => {
  const { cwd, uri, gherkin } = feature;
  const pickle = gherkin.pickles.find(
    (candidate) => candidate.location?.line === line,
  );
  if (!pickle) {
    throw pluginError(`no scenario at ${uri}:${String(line)}`, {
      internal: true,
      owner: packageName,
    });
  }
  const { runtime, callFrames } = await loadedRuntime();
  const label = `Scenario: ${pickle.name}`;
  // The BeforeAll hooks' failure (the support code loaded) as a failed `BeforeAll` step of the
  // story: its row shows it (the play's error section hides an `AssertionError`).
  await beforeAll().catch(async (error: unknown) => {
    await failedStep("BeforeAll", error);
    throw groupedFailure(error, label, context);
  });
  const run = await runtime.runScenario(gherkin.document, pickle, {
    ...(context.abortSignal && { signal: context.abortSignal }),
  });
  const outcome = outcomeOf(run, {
    root: cwd.replace(/\/$/, ""),
    uri,
    colors: false,
    callFrames,
  });
  if ("failures" in outcome) {
    throw groupedFailure(
      thrownFor(outcome.failures, "the scenario failed"),
      label,
      context,
    );
  }
  if ("skip" in outcome) {
    await storyNote(`Skipped${outcome.skip ? `: ${outcome.skip}` : ""}`);
  }
};
