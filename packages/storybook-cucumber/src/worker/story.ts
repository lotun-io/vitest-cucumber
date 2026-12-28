// The running story (a page runs one at a time: `runStory`) and how a scenario's code runs in it: a
// step's as a step of that story (`around`, the runtime's: Storybook's Interactions panel). The
// runtime times only the code itself, never what `around` does, so a step may wait there as long as
// the panel holds it. One instance per page: every import resolves to this file. Browser-safe.
import {
  type Around,
  type ScenarioInfo,
  shownFailure,
} from "@lotun/vitest-cucumber/internal/platform";

/** A story's context, as the addon reads it (Storybook's `StoryContext` has more). */
export interface StoryContextLike {
  /** Storybook's `step`: its `play` returns nothing (a step's result is kept outside it). */
  step?: (label: string, play: () => Promise<void>) => Promise<void> | void;
  /** Aborted as the story is left (torn down, remounted, hot updated); in story tests, with its test. */
  abortSignal: AbortSignal;
  /** Its tags, as Storybook combined them (its scenario's among them: its story test's). */
  tags?: readonly string[];
}

/** The running story's context, if any. */
let current: StoryContextLike | undefined;
/** The last story's run, settled as it ends: the next one waits for it. */
let last: Promise<unknown> = Promise.resolve();

/** The running story's context, if any. */
export const currentStory = () => current;

/**
 * Runs `scenario` in `context`'s story, once the story running ends (a docs page plays several
 * together; the page's World and its uncaught errors' listeners are the running one's). A story left
 * as it waits never runs.
 */
export const runStory = (
  context: StoryContextLike,
  scenario: (around: Around<ScenarioInfo>) => Promise<void>,
) => {
  const run = last.then(async () => {
    if (context.abortSignal.aborted) {
      return;
    }
    current = context;
    try {
      await scenario(aroundOf(context));
    } finally {
      current = undefined;
    }
  });
  last = run.catch(() => undefined);
  return run;
};

/**
 * `error` as Storybook's `step` gets it: a copy with what the Interactions panel shows. Storybook
 * writes on an error it's given (an assertion's diff, its values as text), and the error itself is
 * still the scenario's failure.
 */
const stepErrorOf = (error: object) => {
  const copy = new Error();
  for (const key of [
    "name",
    "message",
    "stack",
    "actual",
    "expected",
    "diff",
    "showDiff",
    // The call it was thrown by (an interaction inside the step): the row that shows it.
    "callId",
  ]) {
    if (key in error) {
      Object.defineProperty(copy, key, {
        value: Reflect.get(error, key),
        configurable: true,
        writable: true,
      });
    }
  }
  return copy;
};

/**
 * Runs `code` as step `label` of a story, failed with its error as the plugin shows it. In a story
 * that was left, as it is: the panel, holding a step of it, would wait for nobody.
 */
const storyStep = async (
  { step, abortSignal }: StoryContextLike,
  label: string,
  code: () => Promise<void>,
) => {
  if (!step || abortSignal.aborted) {
    return code();
  }
  await step(label, async () => {
    await code().catch((error: unknown) => {
      throw stepErrorOf(shownFailure(error, { text: label }));
    });
  });
};

/**
 * The runtime's `around` in `context`'s story: a step's code a step of it, a hook's as it is. The
 * runtime keeps the code's own failure, whatever's thrown here after it; Storybook's `step` failing
 * before it ran the code is the step's failure.
 */
const aroundOf =
  (context: StoryContextLike): Around<ScenarioInfo> =>
  (info, run) =>
    info.kind === "Step" ? storyStep(context, info.text, run) : run();

/** Adds a step `label` that failed with `error` to `context`'s story (the BeforeAll hooks': no step of a scenario). */
export const failedStep = (
  context: StoryContextLike,
  label: string,
  error: unknown,
) =>
  storyStep(context, label, () => Promise.reject(error as Error)).catch(
    () => undefined,
  );

/** Adds an empty step `label` to `context`'s story (a skip). */
export const storyNote = (context: StoryContextLike, label: string) =>
  storyStep(context, label, () => Promise.resolve());
