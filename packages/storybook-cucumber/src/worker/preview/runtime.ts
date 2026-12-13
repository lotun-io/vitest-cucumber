// The runtime in Storybook's own preview (`storybook dev`, a static build), one per page (the
// page's on the support module the preset serves; `previewRuntime` on any support code): the
// support code loaded and the BeforeAll hooks run once, at the project's `beforeAll`
// (`./annotation.ts`) or the first story that plays, whichever comes first, their error each
// story's (a story's play runs them again: their run kept); the AfterAll hooks once after them (at
// the `beforeAll`'s cleanup: a later story runs BeforeAll again). Each scenario's run aborted by
// its story's `abortSignal` (the story torn down, remounted, or hot updated while it plays): the
// running step fails at once, the After hooks still run; each step's code a step of the story
// (its play's `aroundStep`, `../story.ts`: the Interactions panel). Its failures thrown as they are (several in
// one AggregateError), Storybook's log of them in the scenario's console group, what no engine's
// console shows logged with it (`./consoleGroups.ts`); a skipped scenario passes, its skip a note
// (a story can't be skipped). The preview only.
import {
  type Around,
  type Failure,
  type Feature,
  type LoadedRuntime,
  loadRuntime,
  type Locate,
  outcomeOf,
  pluginError,
  type StepInfo,
} from "@lotun/vitest-cucumber/internal/platform";
import { packageName } from "../../utils/packageName.ts";
import { failedStep, type StoryContextLike, storyNote } from "../story.ts";
import { groupedFailure, membersLogged } from "./consoleGroups.ts";
import { previewHost } from "./host.ts";
import { previewLocate } from "./locate.ts";
import type { PreviewSupport } from "./support.ts";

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

/**
 * What a preview's runtime is made on: the project's support code (none without the preset), and
 * how its calls are located.
 */
export interface PreviewSource {
  support: () => Promise<PreviewSupport | undefined>;
  locate: () => Locate;
}

/** A preview's runtime on `source`: its BeforeAll and AfterAll runs, a scenario's run in its story. */
export const previewRuntime = ({ support, locate }: PreviewSource) => {
  /** The runtime, loaded once (its support code). */
  let loaded: Promise<LoadedRuntime> | undefined;
  /**
   * The BeforeAll hooks' run, until AfterAll ran: what it throws, made once (each story that plays
   * throws it again).
   */
  let beforeAllRun: Promise<{ thrown?: unknown }> | undefined;

  /** The runtime: its support code loaded once. */
  const loadedRuntime = () =>
    (loaded ??= support().then((served) =>
      served
        ? loadRuntime({
            feature: served.run,
            importSupport: served.importSupport,
            host: previewHost(locate()),
          })
        : Promise.reject(
            pluginError(
              "the preview's support code isn't served by the addon's preset",
              { internal: true, owner: packageName },
            ),
          ),
    ));

  /** Loads the support code and runs the BeforeAll hooks, unless they ran: their failures thrown. */
  const beforeAll = async () => {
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
   * Runs the AfterAll hooks, once, if BeforeAll ran: their failures thrown (Storybook logs a
   * cleanup's error, no story's: their members logged first, `membersLogged`).
   */
  const afterAll = async () => {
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

  /**
   * Runs `feature`'s scenario, or example, at Gherkin `line` in its story (`context`), each step's
   * code inside its play's `aroundStep`.
   */
  const runScenario = async (
    feature: Feature,
    line: number,
    context: StoryContextLike,
    aroundStep: Around<StepInfo>,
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
    const label = `Scenario: ${pickle.name}`;
    // The support code failing as it loads (a file throwing as it's imported, a call the runtime
    // refuses): the story's failure, in its scenario's console group as its others are, so an
    // AggregateError a support file throws has its members logged and a cyclic cause is cut.
    const { runtime, callFrames } = await loadedRuntime().catch(
      (error: unknown) => {
        throw groupedFailure(error, label, context);
      },
    );
    // The BeforeAll hooks' failure (the support code loaded) as a failed `BeforeAll` step of the
    // story: its row shows it (the play's error section hides an `AssertionError`).
    await beforeAll().catch(async (error: unknown) => {
      await failedStep("BeforeAll", error);
      throw groupedFailure(error, label, context);
    });
    // Each step's code a step of the story (the Interactions panel).
    const run = await runtime.runScenario(gherkin.document, pickle, {
      ...(context.abortSignal && { signal: context.abortSignal }),
      aroundStep,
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

  return { beforeAll, afterAll, runScenario };
};

/**
 * The page's runtime, on the support module the preset serves. The module by a dynamic import: a
 * bundler never puts a value in its place (a static import's `support`, the placeholder's
 * `undefined`, would be inlined by the addon's build, the preset's served code never read), and
 * Vite resolves it through the preset's plugin all the same.
 */
export const { beforeAll, afterAll, runScenario } = previewRuntime({
  support: () => import("./support.ts").then((served) => served.support),
  locate: previewLocate,
});
