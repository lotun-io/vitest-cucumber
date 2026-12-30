// The runtime in Storybook's own preview (`storybook dev`, a static build), one per page (the
// page's on the support module the preset serves; `previewRuntime` on any support code): the
// support code loaded and the BeforeAll hooks run once, at the project's `beforeAll`
// (`./index.ts`) or the first story that plays, whichever comes first, their failure each
// story's; the AfterAll hooks once after them (at the `beforeAll`'s cleanup, once no
// scenario runs: a later story runs BeforeAll again). A scenario runs in its story's play (`../story.ts`), cancelled by its story's
// `abortSignal`: the running step is waited for within its limit, then the After hooks run, and
// Storybook waits for both as it leaves the story (`ended`, `./feature.ts`). Every function has its
// limit, as in Vitest (the project's Vitest settings, in the support module: `./supportModule.ts`), and none
// of the time between two of them counts: the panel holds a step before it starts, a hook never
// (`./hiddenCall.ts`). A skipped scenario passes, its skip a note (a story can't be skipped). The
// preview only.
import {
  createFeatureRunner,
  createLimits,
  type Feature,
  type Locate,
  pluginError,
  type VitestTimeouts,
} from "@lotun/vitest-cucumber/internal/platform";
import { packageName } from "../../utils/names.ts";
import {
  failedStep,
  runStory,
  type StoryContextLike,
  storyNote,
} from "../story.ts";
import { previewError } from "./failures.ts";
import { hiddenCall } from "./hiddenCall.ts";
import { previewLocate } from "./locate.ts";
import { previewSupport } from "./support.ts";
import type { PreviewSupport } from "./supportModule.ts";

/** Settles once `signal` is aborted. */
const abortOf = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
    } else {
      signal.addEventListener("abort", () => resolve(), { once: true });
    }
  });

/** What a preview's runtime is made on: the project's support code (none without the preset), how its calls are located. */
export interface PreviewSource {
  support: () => Promise<PreviewSupport | undefined>;
  locate: () => Locate;
}

/** A preview's runtime on `source`: its BeforeAll and AfterAll runs, a scenario's run in its story. */
export const previewRuntime = ({ support, locate }: PreviewSource) => {
  /** The project's Vitest timeouts and tags, once its support module is loaded. */
  let vitest: VitestTimeouts;
  const limits = createLimits(() => vitest);

  /** The page's feature runner (the plugin's), on the support code served. */
  const runner = createFeatureRunner({
    host: {
      environment: {},
      locate: () => locate(),
      warn: (message) => {
        console.warn(message);
      },
      conventions: limits.withTagTimeouts,
      checkDefaults: limits.checkDefaults,
    },
    owner: packageName,
    support: async () => {
      const served = await support();
      if (!served) {
        throw pluginError(
          "the preview's support code isn't served by the addon's preset",
          { internal: true, owner: packageName },
        );
      }
      if ("error" in served.vitest) {
        // Main's error, its message whole: frames would be the addon's.
        const { error: message } = served.vitest;
        throw Object.assign(new Error(message), { stack: `Error: ${message}` });
      }
      vitest = served.vitest;
      return served;
    },
  });

  /** The support code's default timeouts, once it's loaded; its failure logged as `label`'s, if given. */
  const loadedTimeouts = async (label?: string) => {
    const { timeouts } = await runner.load().catch((value: unknown) => {
      throw previewError([{ value }], "the support code failed", label);
    });
    return timeouts;
  };

  /** Runs the BeforeAll or AfterAll hooks, unless they ran: their failures thrown, logged as `label`'s, if given. */
  const globalHooks =
    (kind: "beforeAll" | "afterAll", name: string) =>
    async (label?: string) => {
      const outcome = await runner[kind]({
        timeouts: limits.globalTimeouts(await loadedTimeouts(label)),
      });
      if (outcome && "failures" in outcome) {
        throw previewError(outcome.failures, `${name} failed`, label);
      }
    };
  const beforeAll = globalHooks("beforeAll", "BeforeAll");
  const afterAll = globalHooks("afterAll", "AfterAll");

  /** Each story's run going on, by its story's `abortSignal` (one a render). */
  const runs = new Map<AbortSignal, Promise<void>>();

  /** Runs `feature`'s scenario, or example, at Gherkin `line` in its story (`context`), up to its After hooks' end. */
  const runScenario = (
    feature: Feature,
    line: number,
    context: StoryContextLike,
  ) => {
    const { abortSignal: signal, tags = [] } = context;
    const run = runStory(context, async (around) => {
      const label = `Scenario: ${runner.scenarioAt(feature, line).name}`;
      const timeouts = await loadedTimeouts(label);
      // A story left meanwhile runs nothing: the hooks go on for the next one. Their failure's row
      // is a step of its own (the panel hides a play's `AssertionError` that has none).
      await Promise.race([
        abortOf(signal),
        beforeAll("BeforeAll").catch(async (error: unknown) => {
          await failedStep(context, "BeforeAll", error);
          throw error;
        }),
      ]);
      if (signal.aborted) {
        return;
      }
      const outcome = await runner.runScenario(feature, line, {
        signal,
        around: (info, code) =>
          info.kind === "Step" ? around(info, code) : hiddenCall(code),
        colors: false,
        timeouts: limits.scenarioTimeouts(timeouts, tags),
      });
      if ("failures" in outcome) {
        throw previewError(outcome.failures, "the scenario failed", label);
      }
      if ("skip" in outcome) {
        // The panel may hold it: a story left meanwhile waits for it no more, or no other story opens.
        await Promise.race([
          abortOf(signal),
          storyNote(
            context,
            `Skipped${outcome.skip ? `: ${outcome.skip}` : ""}`,
          ),
        ]);
      }
    }).finally(() => runs.delete(signal));
    runs.set(signal, run);
    // A play that was left ends with its abort: after one that ends well, the panel no longer holds the
    // steps of the next ("start" pressed as this one plays).
    return run.then(() => {
      signal.throwIfAborted();
    });
  };

  return {
    /** The project's, before any story: nothing logged, its failure is each story's, logged there. */
    beforeAll: () => beforeAll(),
    /**
     * The AfterAll hooks, once no scenario runs: Storybook cancels those running as it sets its
     * annotations up again (its `onStoryHotUpdated`), and their After hooks still use the context.
     */
    afterAll: async () => {
      await Promise.allSettled(runs.values());
      await afterAll("AfterAll");
    },
    runScenario,
    /** Settles once `context`'s story's scenario ended, however it did (at once: none runs). */
    ended: async ({ abortSignal }: StoryContextLike) => {
      await runs.get(abortSignal)?.catch(() => undefined);
    },
  };
};

/**
 * The page's runtime, on the support module the preset serves. One per page, so nothing this module
 * imports may change as a file is saved: the support code comes by `./support.ts`.
 */
export const { beforeAll, afterAll, runScenario, ended } = previewRuntime({
  support: previewSupport,
  locate: previewLocate,
});
