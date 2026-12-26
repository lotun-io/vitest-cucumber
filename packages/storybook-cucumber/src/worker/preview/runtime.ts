// The runtime in Storybook's own preview (`storybook dev`, a static build), one per page (the
// page's on the support module the preset serves; `previewRuntime` on any support code): the
// support code loaded and the BeforeAll hooks run once, at the project's `beforeAll`
// (`./index.ts`) or the first story that plays, whichever comes first, their error each
// story's (a story's play runs them again: their run kept); the AfterAll hooks once after them (at
// the `beforeAll`'s cleanup: a later story runs BeforeAll again). Each scenario's run cancelled by
// its story's `abortSignal` (the story torn down, remounted, or hot updated while it plays): the
// running step has half a second to end; each step's code a step of the story (its play's `around`,
// `../story.ts`: the Interactions panel). Its play ends with its steps, so the story is seen as they
// left it; the After hooks run as Storybook leaves the story (`enterStory`'s cleanup, a `beforeEach` of the scenario's
// story, `../feature.ts`), which Storybook waits for before it plays anything else:
// theirs is the one limit here. What fails in them is the console's, the story being over. Its failures thrown as they are (several in
// one AggregateError), Storybook's log of them in the scenario's console group, what no engine's
// console shows logged with it (`./consoleGroups.ts`); a skipped scenario passes, its skip a note
// (a story can't be skipped). The preview only.
import {
  type Around,
  createFeatureRunner,
  type Failure,
  type Feature,
  type Locate,
  pluginError,
  type ScenarioInfo,
} from "@lotun/vitest-cucumber/internal/platform";
import { packageName } from "../../utils/packageName.ts";
import { failedStep, type StoryContextLike, storyNote } from "../story.ts";
import { groupedFailure, logFailures, membersLogged } from "./consoleGroups.ts";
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

/** An After hook's limit without one of its own or the project's: Vitest's in browser mode. */
const afterHookTimeout = 30_000;

const afterHookAdvice =
  "\nIf this is a long-running hook, give it a timeout option or configure it globally with defineSupport's timeouts.";

/** Storybook's context itself: a `beforeEach` and a play may get a proxy of it (`hideArgTypes`). */
const contextOf = (context: StoryContextLike): object =>
  (context as { context?: object | null }).context ?? context;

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
 * What a preview's runtime is made on: the project's support code (none without the preset), and
 * how its calls are located.
 */
export interface PreviewSource {
  support: () => Promise<PreviewSupport | undefined>;
  locate: () => Locate;
}

/** A preview's runtime on `source`: its BeforeAll and AfterAll runs, a scenario's run in its story. */
export const previewRuntime = ({ support, locate }: PreviewSource) => {
  /**
   * The page's feature runner (the plugin's: the support code loaded once, BeforeAll and AfterAll
   * once, each run's outcome), on the support code served (none: the addon's error).
   */
  const runner = createFeatureRunner({
    host: previewHost(locate),
    owner: packageName,
    support: () =>
      support().then(
        (served) =>
          served ??
          Promise.reject(
            pluginError(
              "the preview's support code isn't served by the addon's preset",
              { internal: true, owner: packageName },
            ),
          ),
      ),
  });

  /** Loads the support code and runs the BeforeAll hooks, unless they ran: their failures thrown. */
  const beforeAll = async () => {
    const outcome = await runner.beforeAll();
    if ("failures" in outcome) {
      throw thrownFor(outcome.failures, "BeforeAll failed");
    }
  };

  /**
   * Runs the AfterAll hooks, once, if BeforeAll ran: their failures thrown (Storybook logs a
   * cleanup's error, no story's: their members logged first, `membersLogged`).
   */
  const afterAll = async () => {
    const outcome = await runner.afterAll();
    if (outcome && "failures" in outcome) {
      throw membersLogged(thrownFor(outcome.failures, "AfterAll failed"));
    }
  };

  /** Each story's scenario, by its context: how to end it. */
  const scenarios = new WeakMap<object, () => Promise<void>>();
  /** The last scenario played, its story's id. */
  let last: { id: string | undefined; end: () => Promise<void> } | undefined;

  /**
   * A scenario's story's own `beforeEach`: its cleanup ends the scenario played in the story, if one
   * was, as Storybook leaves it: its After hooks run once its steps ended. A story rendered again as it
   * is (its args changed: its `beforeEach` functions run again, no play) ends the one played before, so
   * the After hooks still run ahead of every cleanup. Steps that don't end within an After hook's time (an
   * AfterStep hook that hangs) aren't waited for: Storybook then reloads the page.
   */
  const enterStory = (context: StoryContextLike) => {
    const before = last?.id === context.id ? last?.end : undefined;
    return async () => {
      await (scenarios.get(contextOf(context)) ?? before)?.();
    };
  };

  /**
   * Runs `feature`'s scenario, or example, at Gherkin `line` in its story (`context`), each step's
   * code inside its play's `around`: settles once its steps ended, its After hooks left to `enterStory`'s cleanup.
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
    const afterHook = timeouts.hook || afterHookTimeout;
    const steps =
      Promise.withResolvers<Awaited<ReturnType<typeof runner.runScenario>>>();
    const storyLeft = Promise.withResolvers<undefined>();
    // Each step's code a step of the story (the Interactions panel).
    const ran = runner.runScenario(feature, line, {
      signal: abortSignal,
      around,
      colors: false,
      timeouts: { afterHook },
      hookAdvice: afterHookAdvice,
      stepsEnded: (outcome) => {
        steps.resolve(outcome);
        return storyLeft.promise;
      },
    });
    ran.then(steps.resolve, steps.reject);
    const end = async () => {
      storyLeft.resolve(undefined);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), afterHook);
      });
      const ended = await Promise.race([
        late,
        steps.promise.then(
          () => true,
          () => true,
        ),
      ]);
      clearTimeout(timer);
      if (!ended) {
        return;
      }
      // A run that crashed is its play's failure.
      const outcome = await ran.catch(() => ({}));
      if ("failures" in outcome) {
        logFailures(
          outcome.failures.map(({ value }) => value),
          label,
        );
      }
    };
    // Once, however many times Storybook asks (a story rendered again as it is has a cleanup of each).
    let ending: Promise<void> | undefined;
    const endOnce = () => (ending ??= end());
    scenarios.set(contextOf(context), endOnce);
    last = { id: context.id, end: endOnce };
    const outcome = await steps.promise;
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
});
