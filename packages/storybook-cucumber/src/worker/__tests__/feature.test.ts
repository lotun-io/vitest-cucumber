import { describe, expect, test } from "vitest";
import { runKey } from "../../utils/names.ts";
import { createFeature, type RunAt } from "../feature.ts";
import { currentStory } from "../story.ts";

/** A story's context: Storybook's signal, never aborted (all a play's context needs). */
const storyContext = () => ({ abortSignal: new AbortController().signal });

/** A host's run of a scenario at a line, recording each line it runs and the story running then. */
const recorded = () => {
  const runs: { line: number; story: unknown }[] = [];
  const runAt: RunAt = async (line) => {
    runs.push({ line, story: currentStory() });
  };
  return { runs, runAt };
};

/** Runs nothing. */
const none = () => Promise.resolve();

/** A story's context with a story test's run written on it. */
const withRun = <Context extends object>(
  context: Context,
  runAt: RunAt,
  signal: AbortSignal,
) => ({ ...context, [runKey]: { runAt, signal } });

describe("a feature's play of a scenario, or Outline row, at its line", () => {
  test("by the host's `runAt`: the scenario at that line, the story running as it runs", async () => {
    const { runs, runAt } = recorded();
    const context = storyContext();
    await createFeature(runAt).play(3, context);
    expect(runs).toEqual([{ line: 3, story: context }]);
    expect(currentStory()).toBeUndefined();
  });

  test("unmounted: the steps get Storybook's `mount`, and only they mount the story", async () => {
    const mounts: unknown[][] = [];
    const mount = async (...args: unknown[]) => {
      mounts.push(args);
    };
    const mounting = createFeature(async () => {
      await currentStory()?.mount?.("<Button big />");
    });
    await mounting.play(3, { ...storyContext(), mount });
    expect(mounts).toEqual([["<Button big />"]]);
    mounts.length = 0;
    await createFeature(none).play(3, { ...storyContext(), mount });
    expect(mounts).toEqual([]);
  });

  test("without a host's run or a story test's: nothing", async () => {
    await createFeature().play(3, storyContext());
    expect(currentStory()).toBeUndefined();
  });

  test("a story test's run on the context: its `runAt`, not the host's", async () => {
    const host = recorded();
    const test = recorded();
    const context = withRun(
      storyContext(),
      test.runAt,
      new AbortController().signal,
    );
    await createFeature(host.runAt).play(3, context);
    await createFeature().play(7, context);
    expect(host.runs).toEqual([]);
    expect(test.runs.map(({ line }) => line)).toEqual([3, 7]);
  });

  test("a story test's run whose test is over (its signal aborted) plays nothing, and doesn't wait for the story playing", async () => {
    const { runs, runAt } = recorded();
    const testController = new AbortController();
    const feature = createFeature(none);
    await feature.play(
      3,
      withRun(storyContext(), runAt, testController.signal),
    );
    expect(runs.map(({ line }) => line)).toEqual([3]);
    testController.abort();
    // A story playing, until released: a play that ran would wait for it.
    let release = () => {};
    const playing = createFeature(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    ).play(7, storyContext());
    await feature.play(
      3,
      withRun(storyContext(), runAt, testController.signal),
    );
    expect(runs.map(({ line }) => line)).toEqual([3]);
    release();
    await playing;
  });
});

describe("the scenario's story: Storybook's own context, never a copy", () => {
  test.for(["the host's run", "a story test's run"] as const)(
    "%s: the context the play got, what a step writes on it (`args`) Storybook's",
    async (which) => {
      const story = { ...storyContext(), args: { label: "A" } };
      const seen: unknown[] = [];
      const runAt: RunAt = async () => {
        const current = currentStory() as typeof story;
        seen.push(current);
        current.args = { label: "B" };
      };
      const context =
        which === "the host's run"
          ? story
          : withRun(story, runAt, new AbortController().signal);
      await createFeature(runAt).play(3, context);
      expect(seen).toEqual([context]);
      expect(seen[0]).toBe(context);
      expect(context.args).toEqual({ label: "B" });
    },
  );

  test("its `abortSignal` as it is: a story test's run writes its own (`./vitest/cucumberTests.ts`)", async () => {
    const story = new AbortController();
    const context = withRun(
      { abortSignal: story.signal },
      async () => undefined,
      new AbortController().signal,
    );
    await createFeature().play(3, context);
    expect(context.abortSignal).toBe(story.signal);
  });
});

describe("what a feature's stories module takes of its stories file", () => {
  test("a story: as it is; a function story: its function its `render` too", () => {
    const feature = createFeature(none);
    const story = { args: { label: "A" } };
    expect(feature.storyOf(story)).toBe(story);
    const fn = Object.assign(() => null, { args: { label: "B" } });
    expect(feature.storyOf(fn)).toEqual({ args: { label: "B" }, render: fn });
  });

  test("a story of a host with a `beforeEach` of its own: last of the story's own", () => {
    const enter = () => none;
    const feature = createFeature(none, enter);
    const [one, two] = [() => undefined, () => undefined];
    for (const [own, expected] of [
      [undefined, [enter]],
      [one, [one, enter]],
      [
        [one, two],
        [one, two, enter],
      ],
    ]) {
      const story = { args: { label: "A" }, ...(own && { beforeEach: own }) };
      const input = { ...story };
      expect(feature.storyOf(story)).toEqual({
        args: { label: "A" },
        beforeEach: expected,
      });
      expect(story).toEqual(input);
    }
  });

  test("a factory story (CSF 4, `meta.story(…)`): its input", () => {
    const input = { args: { label: "A" } };
    expect(createFeature(none).storyOf({ _tag: "Story", input })).toBe(input);
  });

  test("the meta: the module's default export, a factory meta's input; none, its first factory story's meta's input", () => {
    const feature = createFeature(none);
    expect(feature.metaOf({ default: { title: "A" } })).toEqual({ title: "A" });
    expect(
      feature.metaOf({ default: { _tag: "Meta", input: { title: "B" } } }),
    ).toEqual({ title: "B" });
    const meta = { _tag: "Meta", input: { title: "C" } };
    expect(
      feature.metaOf({ Primary: { _tag: "Story", input: {}, meta } }),
    ).toEqual({ title: "C" });
    expect(feature.metaOf({})).toEqual({});
  });

  test("the meta: without the stories it selects, its play or its id", () => {
    const meta = {
      title: "Button",
      id: "my-button",
      component: "Button",
      includeStories: ["Primary"],
      excludeStories: /Data$/,
      play: async () => undefined,
    };
    expect(createFeature(none).metaOf({ default: meta })).toEqual({
      title: "Button",
      component: "Button",
    });
  });
});
