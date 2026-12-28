// The runtime in Storybook's own preview (`storybook dev`, a static build), one per page (the
// page's on the support module the preset serves; `previewRuntime` on any support code): the
// support code loaded and the BeforeAll hooks run once, at the project's `beforeAll`
// (`./index.ts`) or the first story that plays, whichever comes first, their error each
// story's (a story's play runs them again: their run kept); the AfterAll hooks once after them (at
// the `beforeAll`'s cleanup: a later story runs BeforeAll again). Each scenario's run cancelled by
// its story's `abortSignal` (the story torn down, remounted, or hot updated while it plays): the
// running step is waited for within its limit, then the After hooks run; each step's code a step of the story
// (its play's `around`, `../story.ts`: the Interactions panel). Its After hooks run in its play too,
// right after its steps, as in Vitest: one that fails fails the story, and what they reset is reset in
// the story as it's seen. A story left while its scenario runs is waited for (`enterStory`'s cleanup, a
// `beforeEach` of the scenario's story, `../feature.ts`), so nothing else plays over its After hooks and
// Storybook doesn't reload the page. Every function has its limit, as in Vitest: the project's Vitest
// settings, in the support module (`./support.ts`). It starts again after a pause of the
// panel's (`./panelPauses.ts`). Its failures thrown as they are (several in
// one AggregateError), Storybook's log of them in the scenario's console group, what no engine's
// console shows logged with it (`./consoleGroups.ts`); a skipped scenario passes, its skip a note
// (a story can't be skipped). The preview only.
import {
  type Around,
  createFeatureRunner,
  createLimits,
  type Failure,
  type Feature,
  type Locate,
  pluginError,
  type ScenarioInfo,
  type VitestTimeouts,
} from "@lotun/vitest-cucumber/internal/platform";
import { packageName } from "../../utils/names.ts";
import { failedStep, type StoryContextLike, storyNote } from "../story.ts";
import { groupedFailure, membersLogged } from "./consoleGroups.ts";
import { previewHost } from "./host.ts";
import { previewLocate } from "./locate.ts";
import { panelPauses } from "./panelPauses.ts";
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

/** Main's error (its message, the addon's name in it) as the page throws it: no frames, they'd be the addon's. */
const mainError = (message: string) => {
  const error = new Error(message);
  error.stack = `Error: ${message}`;
  return error;
};

/** Settles once `signal` is aborted. */
const abortOf = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
    } else {
      signal.addEventListener("abort", () => resolve(), { once: true });
    }
  });

/**
 * What a preview's runtime is made on: the project's support code (none without the preset), how its
 * calls are located, whether the play is held.
 */
export interface PreviewSource {
  support: () => Promise<PreviewSupport | undefined>;
  locate: () => Locate;
  isPaused: () => boolean;
}

/** A preview's runtime on `source`: its BeforeAll and AfterAll runs, a scenario's run in its story. */
export const previewRuntime = ({
  support,
  locate,
  isPaused,
}: PreviewSource) => {
  /** The project's Vitest timeouts and tags, once its support module is loaded. */
  let vitest: VitestTimeouts;
  const limits = createLimits(() => vitest);

  /** The support code served, its Vitest settings kept; none served, or without them: the addon's error. */
  const servedSupport = async () => {
    const served = await support();
    if (!served) {
      throw pluginError(
        "the preview's support code isn't served by the addon's preset",
        { internal: true, owner: packageName },
      );
    }
    const { vitest: read } = served;
    if ("error" in read) {
      throw mainError(read.error);
    }
    vitest = read;
    return served;
  };

  /**
   * The page's feature runner (the plugin's: the support code loaded once, BeforeAll and AfterAll
   * once, each run's outcome), on the support code served.
   */
  const runner = createFeatureRunner({
    host: previewHost({ locate, isPaused }, limits),
    owner: packageName,
    support: servedSupport,
  });

  /** Loads the support code and runs the BeforeAll hooks, unless they ran: their failures thrown. */
  const beforeAll = async () => {
    const { timeouts } = await runner.load();
    const outcome = await runner.beforeAll({
      timeouts: limits.globalTimeouts(timeouts),
    });
    if ("failures" in outcome) {
      throw thrownFor(outcome.failures, "BeforeAll failed");
    }
  };

  /**
   * Runs the AfterAll hooks, once, if BeforeAll ran: their failures thrown (Storybook logs a
   * cleanup's error, no story's: their members logged first, `membersLogged`).
   */
  const afterAll = async () => {
    const { timeouts } = await runner.load();
    const outcome = await runner.afterAll({
      timeouts: limits.globalTimeouts(timeouts),
    });
    if (outcome && "failures" in outcome) {
      throw membersLogged(thrownFor(outcome.failures, "AfterAll failed"));
    }
  };

  /** The scenario playing, if any (a page plays one at a time): its end. */
  let playing: Promise<unknown> | undefined;

  /**
   * A scenario's story's own `beforeEach`: its cleanup waits, as Storybook leaves the story, for the
   * scenario still running, aborted by then: its running step, then its After hooks, each inside its
   * limit.
   */
  const enterStory = () => async () => {
    await playing;
  };

  /**
   * Runs `feature`'s scenario, or example, at Gherkin `line` in its story (`context`), each step's
   * code inside its play's `around`: settles once its After hooks ended.
   */
  const runScenario = async (
    feature: Feature,
    line: number,
    context: StoryContextLike,
    around: Around<ScenarioInfo>,
  ) => {
    const label = `Scenario: ${runner.scenarioAt(feature, line).name}`;
    const { abortSignal } = context;
    const left = abortOf(abortSignal);
    // The support code failing as it loads (a file throwing as it's imported, a call the runtime
    // refuses): the story's failure, in its scenario's console group as its others are, so an
    // AggregateError a support file throws has its members logged and a cyclic cause is cut.
    const { timeouts } = await runner.load().catch((error: unknown) => {
      throw groupedFailure(error, label, context);
    });
    // The BeforeAll hooks' failure (the support code loaded) as a failed `BeforeAll` step of the
    // story: its row shows it (the play's error section hides an `AssertionError`).
    // A story left meanwhile plays nothing: the hooks go on for the next one.
    await Promise.race([
      left,
      beforeAll().catch(async (error: unknown) => {
        await failedStep("BeforeAll", error);
        throw groupedFailure(error, label, context);
      }),
    ]);
    if (abortSignal.aborted) {
      return;
    }
    // Each step's code a step of the story (the Interactions panel).
    const ran = runner.runScenario(feature, line, {
      signal: abortSignal,
      around,
      colors: false,
      timeouts: limits.scenarioTimeouts(timeouts, context.tags ?? []),
    });
    playing = ran.catch(() => undefined);
    const outcome = await ran.finally(() => {
      playing = undefined;
    });
    if ("failures" in outcome) {
      throw groupedFailure(
        thrownFor(outcome.failures, "the scenario failed"),
        label,
        context,
      );
    }
    if ("cancelled" in outcome) {
      throw groupedFailure(abortSignal.reason, label, context);
    }
    if ("skip" in outcome) {
      await storyNote(`Skipped${outcome.skip ? `: ${outcome.skip}` : ""}`);
    }
  };

  return { beforeAll, afterAll, runScenario, enterStory };
};

/**
 * The page's runtime, on the support module the preset serves. The module by a dynamic import: a
 * bundler never puts a value in its place (a static import's `support`, the placeholder's
 * `undefined`, would be inlined by the addon's build, the preset's served code never read), and
 * Vite resolves it through the preset's plugin all the same.
 */
export const { beforeAll, afterAll, runScenario, enterStory } = previewRuntime({
  support: () => import("./support.ts").then((served) => served.support),
  locate: previewLocate,
  isPaused: panelPauses(),
});
