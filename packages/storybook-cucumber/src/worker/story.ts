// The running story (a page runs one at a time: `runStory`) and how a step's code runs in it. A
// story's `play` (`./feature.ts`) runs its scenario through `runStory`, which gives it the play's
// `aroundStep` for the runtime: a step's code as a step of that story (Storybook's Interactions
// panel). One instance per page: every import resolves to this file. Browser-safe.

import {
  type Around,
  shownFailure,
  type StepInfo,
} from "@lotun/vitest-cucumber/internal/platform";

/** Storybook's `mount`: renders the story (the renderer's arguments, e.g. React's element, or none). */
type StoryMount = (...args: unknown[]) => Promise<unknown>;

/** A story's context, as the addon reads it (Storybook's `StoryContext` has more). */
export interface StoryContextLike {
  /** Storybook's `step`: its `play` returns nothing (a step's result is kept outside it). */
  step?: (label: string, play: () => Promise<void>) => Promise<void> | void;
  /** Storybook's `mount`, in an unmounted scenario's play (`./feature.ts`). */
  mount?: StoryMount;
  /**
   * Storybook's abort of the play (the story torn down, remounted, or hot updated while it plays);
   * in story tests, the test's abort too (the run's `beforeEach` writes it,
   * `./vitest/cucumberTests.ts`). Storybook gives one in every host.
   */
  abortSignal: AbortSignal;
  /** The story's id. */
  id?: string;
  /** The story's parameters: whether Storybook logs its play's error (`throwPlayFunctionExceptions`). */
  parameters?: { throwPlayFunctionExceptions?: boolean };
}

/**
 * A story's play: its context, whether a newer play superseded it (`superseded`), whether its run
 * ended (`ended`: nothing is a step of it after).
 */
interface Play {
  context: StoryContextLike;
  superseded: AbortSignal;
  ended: boolean;
}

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

/**
 * Runs `scenario` (a story's scenario's run, given the play's `aroundStep`: `aroundStepOf`) for
 * `context`'s story, once the story playing ends: a
 * page runs one story at a time (the running story, the page's World and its uncaught errors'
 * listeners are its own). Storybook's preview reloads the page as another story is chosen or the
 * story is remounted mid-play, but not as an HMR update re-renders it: Storybook starts its new
 * play as the old one still runs, and the new one waits here (one superseded in turn as it waits
 * never runs). The old one is superseded: its steps no longer wait for Storybook's `step` and run
 * to their end outside it, their timeouts bounding them (one paused in the Interactions panel's
 * step debugger would never end: Storybook's new play drops the paused step's resolver,
 * `resetState`).
 */
export const runStory = async (
  context: StoryContextLike,
  scenario: (aroundStep: Around<StepInfo>) => Promise<void>,
) => {
  const before = playing;
  before?.supersede.abort();
  const supersede = new AbortController();
  // The story playing ends first, however it ends (its outcome its own play's).
  const run = Promise.resolve(before?.run.catch(() => undefined)).then(
    async () => {
      // Superseded as it waited for the story playing (two updates while it plays): never
      // started, the newest play runs alone (Storybook dropped this one: nobody reads what it
      // would give). One that waited for none starts whatever comes after it.
      if (before && supersede.signal.aborted) {
        return;
      }
      const play: Play = {
        context,
        superseded: supersede.signal,
        ended: false,
      };
      current = play;
      try {
        await scenario(aroundStepOf(play));
      } finally {
        play.ended = true;
        current = undefined;
      }
    },
  );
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
 * The play's Storybook `step`, if it has one, its run hasn't ended and no newer play superseded it:
 * one that waits (its step debugger) settles as soon as the play is superseded.
 */
const storyStepOf = (play: Play | undefined) => {
  const step = play?.context.step;
  if (!play || !step || play.ended || play.superseded.aborted) {
    return undefined;
  }
  return async (label: string, code: () => Promise<void>) => {
    await Promise.race([step(label, code), abortOf(play.superseded)]);
  };
};

/**
 * What Storybook's `step` gets for `error`: a copy if it's an `AssertionError`, the error itself
 * otherwise. Storybook's instrumenter runs `processError` in place on an `AssertionError` at each
 * instrumented call it passes (its diff, its values as text, each cause the same and replaced by a
 * copy), Storybook's `expect` already one: a second pass diffs the text (`Expected: "3"`), and the
 * error is still the run's failure, which the hosts show (a story test's diff Vitest's, from the
 * values; the preview's console the error as thrown). The copy has the error's prototype (its
 * `name`, `instanceof Error`) and own properties (a nested call's `callId`, non-enumerable: the
 * Interactions panel shows the error on that call's row), its `stack` by value (V8's and Firefox's
 * answer only on the error itself), no `cause` (the panel shows none; the pass would walk the
 * error's own). Every other error is never written on (only read), and copied it could break: a
 * `DOMException`'s `name` and `message` are getters that work only on the error itself.
 */
const stepErrorOf = (error: object): object => {
  if (Reflect.get(error, "name") !== "AssertionError") {
    return error;
  }
  const { cause, stack, ...descriptors } =
    Object.getOwnPropertyDescriptors(error);
  return Object.create(Object.getPrototypeOf(error) as object | null, {
    ...descriptors,
    stack: {
      value: Reflect.get(error, "stack"),
      configurable: true,
      writable: true,
    },
  }) as object;
};

/**
 * `play`'s `aroundStep` (the runtime's): a step's code as a step of the play's story. The Interactions
 * panel shows the Gherkin step (`text`), its own interactions nested in it, failed if its code
 * failed (its error as the plugin shows it, `shownFailure`, thrown in the story's step, which
 * marks it; the runtime keeps the code's own failure), as `stepErrorOf` gives it: the error stays
 * as its code threw it. Storybook's `step` failing before it ran the code: that failure is the
 * step's. A play superseded before Storybook ran the code (its step debugger paused): the code
 * runs after, outside the story's steps.
 */
const aroundStepOf =
  (play: Play): Around<StepInfo> =>
  async ({ text }, run) => {
    const step = storyStepOf(play);
    if (!step) {
      return run();
    }
    let started = false;
    try {
      await step(text, async () => {
        started = true;
        await run().catch((error: unknown) => {
          // The error the plugin shows: Storybook's instrumenter marks a step failed only for an
          // Error (`throw "boom"` would leave it active).
          throw stepErrorOf(shownFailure(error, { text }));
        });
      });
    } catch (error) {
      if (!started) {
        throw error;
      }
    }
    if (!started) {
      await run();
    }
  };

/**
 * Adds a step labelled `label` that failed with `error` to the running story (a failure outside
 * the scenario's steps: the preview's BeforeAll hooks', which no story's step ran), as a step's code
 * failing (`aroundStep`: Storybook's `step` gets the error, an `AssertionError` as a copy). The
 * Interactions panel then shows it on that step's row, an `AssertionError` too, whose play's error
 * Storybook hides. Storybook's `step` failing before it ran: its error thrown.
 */
export const failedStep = async (label: string, error: unknown) => {
  const step = storyStepOf(current);
  let started = false;
  await step?.(label, () => {
    started = true;
    return Promise.reject(stepErrorOf(shownFailure(error, { text: label })));
  }).catch((thrown: unknown) => {
    if (!started) {
      throw thrown;
    }
  });
};

/**
 * Adds an empty step labelled `label` to the running story (a skip, an annotation), done once
 * Storybook ran it: in the Interactions panel's step debugger a step waits for the user, and a note
 * not awaited would run after the play ended (Storybook's error then a rejection nobody handles).
 */
export const storyNote = async (label: string) => {
  await storyStepOf(current)?.(label, async () => undefined);
};
