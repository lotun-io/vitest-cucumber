// The running story (a page runs one at a time: `runStory`), the page's runner, and how a step's code runs in
// it. A story's `play` (`./feature.ts`) runs its target through the runner its page has
// (`./vitest/runner.ts` in story tests, `./preview/runner.ts` in Storybook's preview, a static build's too);
// both platforms run a step's or hook's code as a step of the story (`aroundCall`, Storybook's
// Interactions panel: the runtime's `around`), and the preview adds notes (`storyNote`). One instance
// per page: every import resolves to this file.
import type { ScenarioToRun } from "../../types/platform.ts";
import type { FeatureModel } from "../../types/storybook.ts";
import { pluginError } from "../../utils/errors.ts";
import { storybookExpressionOf } from "../../utils/storybookPlaceholders.ts";
import { createRuntimeEnvironment } from "../browser/runtimeEnvironment.ts";
import { scenarioAt } from "../platform/scenario/scenarioAt.ts";

/** Storybook's `mount`: renders the story (the renderer's arguments, e.g. React's element, or none). */
type StoryMount = (...args: unknown[]) => Promise<unknown>;

/** A story's context, as the plugin reads it (Storybook's `StoryContext` has more). */
export interface StoryContextLike {
  /** Storybook's `step`: its `play` returns nothing (a step's result is kept outside it). */
  step?: (label: string, play: () => Promise<void>) => Promise<void> | void;
  /** Storybook's `mount`, in an unmounted scenario's play (`./feature.ts`). */
  mount?: StoryMount;
}

/** What a story's `play` runs: the scenario, or Outline row, at `line` of a feature file. */
interface StoryTarget extends FeatureModel {
  line: number;
}

/**
 * A page's runner: runs a story's target (a scenario, or an Outline's row). Story tests run cucumber's
 * BeforeAll and AfterAll on the worker fixture; the preview's runner runs them too
 * (`./preview/runner.ts`'s `PreviewRunner`).
 */
export interface PageRunner {
  /** Runs `scenario` (the story's target's, `../platform/scenario/scenarioAt.ts`). */
  run(scenario: ScenarioToRun): Promise<void>;
}

/** A story's play: its context, and whether a newer play superseded it (`superseded`). */
interface Play {
  context: StoryContextLike;
  superseded: AbortSignal;
}

let runner: PageRunner | undefined;
/** The play running, if any. */
let current: Play | undefined;
/** The story playing (its run, and how to supersede it), if any: the next one waits for it. */
let playing: { run: Promise<void>; supersede: AbortController } | undefined;

/** Settles once `signal` is aborted. */
const abortOf = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
    } else {
      signal.addEventListener("abort", () => resolve(), { once: true });
    }
  });

/** Sets the page's runner. */
export const setRunner = (pageRunner: PageRunner) => {
  runner = pageRunner;
};

/**
 * Runs `target` (its scenario: the pickle at its line) for `context`'s story, on the page's runner,
 * once the story playing ends: a page runs one story at a time (the running story, the page's World
 * and its uncaught errors' listeners are its own). Storybook's preview reloads the page as another
 * story is chosen or the story is remounted mid-play, but not as an HMR update re-renders it:
 * Storybook starts its new play as the old one still runs, and the new one waits here. The old one
 * is superseded: its steps no longer wait for Storybook's `step` and run to their end outside it,
 * their timeouts bounding them (one paused in the Interactions panel's step debugger would never
 * end: Storybook's new play drops the paused step's resolver, `resetState`).
 */
export const runStory = async (
  context: StoryContextLike,
  target: StoryTarget,
) => {
  const pageRunner = runner;
  if (!pageRunner) {
    throw pluginError(
      "no cucumber runner in this page, add cucumber({ … }) from @lotun/vitest-cucumber/storybook/node to the addons in .storybook/main.ts",
      { quiet: true },
    );
  }
  const before = playing;
  before?.supersede.abort();
  const supersede = new AbortController();
  const run = (async () => {
    // The story playing ends first, however it ends (its outcome its own play's).
    await before?.run.catch(() => undefined);
    current = { context, superseded: supersede.signal };
    try {
      await pageRunner.run(scenarioAt(target, target.line));
    } finally {
      current = undefined;
    }
  })();
  playing = { run, supersede };
  try {
    await run;
  } finally {
    if (playing.run === run) {
      playing = undefined;
    }
  }
};

/** The running story's context, if any. */
export const currentStory = () => current?.context;

/**
 * The running play's Storybook `step`, if it has one and no newer play superseded it: one that
 * waits (its step debugger) settles as soon as the play is superseded.
 */
const storyStepOf = (play: Play | undefined) => {
  const step = play?.context.step;
  if (!play || !step || play.superseded.aborted) {
    return undefined;
  }
  return async (label: string, code: () => Promise<void>) => {
    await Promise.race([step(label, code), abortOf(play.superseded)]);
  };
};

/**
 * A step's or hook's code, as a step of the running story (the runtime's `around`): the Interactions
 * panel shows the Gherkin step, its own interactions nested in it, failed if its code failed (its
 * real error thrown in the story's step, which marks it; the runtime has its outcome already).
 * Storybook's instrumented `step` doesn't give back its function's result: it's kept here.
 */
const aroundCall = async <T extends { failure?: { value: unknown } }>(
  label: string,
  run: () => Promise<T>,
): Promise<T> => {
  const step = storyStepOf(current);
  if (!step) {
    return run();
  }
  /** The code's run: once, in the story's step, or after it if the play was superseded first. */
  let ran: Promise<T> | undefined;
  const once = () => (ran ??= run());
  try {
    await step(label, async () => {
      const outcome = await once();
      if (outcome.failure) {
        throw outcome.failure.value;
      }
    });
  } catch (error) {
    if (!ran) {
      throw error;
    }
  }
  return once();
};

/**
 * A Storybook page's runtime environment: the browser's, each step's code a step of the story, and
 * the Storybook steps' placeholders as `{string}` (node and browser mode keep them as written).
 */
export const storyEnvironment = () => ({
  ...createRuntimeEnvironment(),
  around: aroundCall,
  expressionOf: storybookExpressionOf,
});

/**
 * Adds an empty step labelled `label` to the running story (a skip, an annotation), done once
 * Storybook ran it: in the Interactions panel's step debugger a step waits for the user, and a note
 * not awaited would run after the play ended (Storybook's error then a rejection nobody handles).
 */
export const storyNote = async (label: string) => {
  await storyStepOf(current)?.(label, async () => undefined);
};
