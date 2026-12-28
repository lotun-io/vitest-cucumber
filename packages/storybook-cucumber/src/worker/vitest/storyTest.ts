// A scenario's story's test in story tests: the Vitest addon's own (`testStory`), the story's `play`
// this test's scenario. A story that loads on after its test is over plays nothing.
//
// Storybook runs a story as one call. Its parts are timed apart, each as a hook, by having the story
// wait between them (`gate`), at functions of the story we write:
//
//   Loaders      up to our loader, the last one Storybook runs
//   beforeEach   up to our `mount`, called to render once every `beforeEach` is done
//   Render       up to our `play`
//   (the scenario: its hooks and steps have their own limits)
//   afterEach    from our `play`'s end to the story's
//
// A story a step renders (an unmounted one) has no Render part: its `play` comes first. The cleanup of
// the story before, which Storybook runs as this one starts, is in Loaders. The scenario starts once
// the part before it is over, never in its time. Vitest's hosts only.
import { pluginError } from "@lotun/vitest-cucumber/internal/platform";
import type { HostTest } from "@lotun/vitest-cucumber/internal/worker";
import type { TestContext } from "vitest";
import { packageName } from "../../utils/names.ts";
import { runStory, type StoryContextLike } from "../story.ts";

/** A story's context as its `mount` is made: what's read and written of it here. */
interface MountContext extends StoryContextLike {
  canvas: unknown;
  renderToCanvas: () => Promise<void>;
}

/** Storybook's `mount` annotation: a context's `mount`, given the context. */
type Mount = (
  context: MountContext,
) => (...args: unknown[]) => Promise<unknown>;

/** The Vitest addon's story test (its `testStory`): what it's of, then its test's function. */
export type TestStory = (options: {
  exportName: string;
  story: object;
  meta: object;
  storyId: string;
}) => (test: TestContext) => Promise<void>;

/** A scenario's story, as its test's call carries it. */
export interface ScenarioStory {
  /** The scenario's, or Outline row's, Gherkin line. */
  line: number;
  exportName: string;
  story: object;
  meta: object;
  storyId: string;
  /** Whether a step of the scenario renders the story (Storybook then doesn't, before it). */
  unmounted: boolean;
}

/** A loader: what it gives is the story's `loaded`. */
type Loader = (context: unknown) => unknown;

/** Storybook's default `mount` (`prepareStory`'s). */
const defaultMount: Mount = (context) => async () => {
  await context.renderToCanvas();
  return context.canvas;
};

/** The project's annotations (`setProjectAnnotations`), where Storybook keeps them. */
const project = globalThis as { globalProjectAnnotations?: { mount?: Mount } };

/** A place in the story's run where it waits until what comes next is timed. */
const gate = () => {
  const { promise: reached, resolve: reach } =
    Promise.withResolvers<undefined>();
  const { promise: opened, resolve: open } = Promise.withResolvers<undefined>();
  return {
    reached,
    open: () => {
      open(undefined);
    },
    /** The story's run is here: it goes on once the gate is open. */
    arrive: () => {
      reach(undefined);
      return opened;
    },
  };
};

/** What Storybook gives a play: its context, itself in it (`context`). */
interface PlayContext {
  mount: unknown;
  context: StoryContextLike;
}

/**
 * `play` as one that mounts its story itself, so Storybook doesn't render it first: it reads that from
 * the function's text, which has to name `mount` in its parameter (no comment in it).
 */
const mountingPlay =
  (play: (context: StoryContextLike) => Promise<void> | undefined) =>
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  ({ mount: _mount, context }: PlayContext) =>
    play(context);

/** Runs a scenario's story's test, `testStory`'s, as the plugin's `hostTest` has it. */
export const runStoryTest = async (
  testStory: TestStory,
  { line, story, meta, unmounted, ...options }: ScenarioStory,
  context: TestContext,
  { signal, timed, runScenario }: HostTest,
) => {
  const loaded = gate();
  const prepared = gate();
  const played = gate();
  const failed = Promise.withResolvers<never>();
  /** The story's context, once it plays. */
  let playing: StoryContextLike | undefined;
  const { promise: plays, resolve: startsPlaying } =
    Promise.withResolvers<undefined>();
  const play = (storyContext: StoryContextLike) => {
    // A story that loaded after its test was over plays nothing.
    if (signal.aborted) {
      return undefined;
    }
    playing = storyContext;
    startsPlaying(undefined);
    // A step that renders the story isn't held: its own limit has the render.
    prepared.open();
    return Promise.race([played.arrive(), failed.promise]);
  };
  const { loaders } = story as { loaders?: Loader | Loader[] };
  const { mount: metaMount } = meta as { mount?: Mount };
  const ended = testStory({
    ...options,
    story: {
      ...story,
      // The story's own loaders are the last ones to run: once they're done, all are.
      loaders: async (storyContext: unknown) => {
        const results = await Promise.all(
          [loaders ?? []].flat().map((loader) => loader(storyContext)),
        );
        await loaded.arrive();
        return Object.assign({}, ...results) as object;
      },
      play: unmounted
        ? mountingPlay(play)
        : (each: StoryContextLike) => play(each),
    },
    meta: {
      ...meta,
      // Storybook takes the meta's `mount`, never a story's own. It makes it before anything of the
      // story runs, and calls it to render, once every `beforeEach` is done. Its own `abortSignal` never
      // aborts in a story test (`docs/content/developers/issues.mdx` 46).
      mount: ((storyContext) => {
        storyContext.abortSignal = AbortSignal.any([
          storyContext.abortSignal,
          signal,
        ]);
        const render = (
          metaMount ??
          project.globalProjectAnnotations?.mount ??
          defaultMount
        )(storyContext);
        return (...args) => prepared.arrive().then(() => render(...args));
      }) satisfies Mount,
    },
  })(context);
  // Their failures are thrown below, by the part they're in.
  ended.catch(() => undefined);
  failed.promise.catch(() => undefined);
  const until = (next: Promise<void>) => Promise.race([next, ended]);
  await timed("Loaders", () => until(loaded.reached));
  await timed("beforeEach", () => {
    loaded.open();
    return until(Promise.race([prepared.reached, plays]));
  });
  // It plays already if a step of its scenario is to render it.
  if (!playing) {
    await timed("Render", () => {
      prepared.open();
      return until(plays);
    });
  }
  if (!playing) {
    throw pluginError("the story ended without playing its scenario", {
      owner: packageName,
    });
  }
  try {
    await runStory(playing, (around) => runScenario(line, around));
  } catch (error) {
    failed.reject(error);
    throw error;
  }
  await timed("afterEach", () => {
    played.open();
    return ended;
  });
};
