import { describe, expect, test } from "vitest";
import { createFeature, scenarioPlay } from "../feature.ts";
import { scenarioOf } from "../scenarioPlay.ts";
import { currentStory } from "../story.ts";

/** A story's context: Storybook's signal, never aborted (all a play's context needs). */
const storyContext = () => ({ abortSignal: new AbortController().signal });

/** A host's run of a scenario at a line, recording each line it runs and the story running then. */
const recorded = () => {
  const runs: { line: number; story: unknown }[] = [];
  const runAt = async (line: number) => {
    runs.push({ line, story: currentStory() });
  };
  return { runs, runAt };
};

/** Runs nothing. */
const none = () => Promise.resolve();

describe("a feature's play of a scenario, or Outline row, at its line", () => {
  test("a scenario's: the host runs the scenario at that line, the story running as it runs", async () => {
    const { runs, runAt } = recorded();
    const context = storyContext();
    await createFeature(runAt).playAt({
      line: 3,
      unmounted: false,
    })(context);
    expect(runs).toEqual([{ line: 3, story: context }]);
    expect(currentStory()).toBeUndefined();
  });

  test("its text: an unmounted one's destructures `mount` (Storybook doesn't render first), any other's doesn't", () => {
    const feature = createFeature(none);
    expect(
      feature.playAt({ line: 3, unmounted: false }).toString(),
    ).not.toContain("mount");
    // In its parameter: the form Storybook reads (`getUsedProps`) that a minifier keeps.
    expect(feature.playAt({ line: 3, unmounted: true }).toString()).toMatch(
      /^async \(\{\s*mount,/,
    );
  });

  test("unmounted: the steps get Storybook's `mount`, and only they mount the story", async () => {
    const mounts: unknown[][] = [];
    const mount = async (...args: unknown[]) => {
      mounts.push(args);
    };
    const mounting = createFeature(async () => {
      await currentStory()?.mount?.("<Button big />");
    });
    await mounting.playAt({ line: 3, unmounted: true })({
      ...storyContext(),
      mount,
    });
    expect(mounts).toEqual([["<Button big />"]]);
    mounts.length = 0;
    await createFeature(none).playAt({ line: 3, unmounted: true })({
      ...storyContext(),
      mount,
    });
    expect(mounts).toEqual([]);
  });

  test("marked with what it was made of, whatever its story", () => {
    const feature = createFeature(none);
    expect(scenarioOf(feature.playAt({ line: 3, unmounted: false }))).toEqual({
      line: 3,
      unmounted: false,
    });
    expect(scenarioOf(feature.playAt({ line: 12, unmounted: true }))).toEqual({
      line: 12,
      unmounted: true,
    });
  });

  test("a feature without a host's run: its plays are marked, and play nothing", async () => {
    const play = createFeature().playAt({ line: 3, unmounted: false });
    expect(scenarioOf(play)).toEqual({ line: 3, unmounted: false });
    await play(storyContext());
    expect(currentStory()).toBeUndefined();
  });

  test("a play whose `testSignal` is aborted plays nothing, and doesn't wait for the story playing", async () => {
    const { runs, runAt } = recorded();
    const testController = new AbortController();
    const play = scenarioPlay(
      { line: 3, unmounted: false },
      runAt,
      testController.signal,
    );
    await play(storyContext());
    expect(runs.map(({ line }) => line)).toEqual([3]);
    testController.abort();
    // A story playing, until released: a play that ran would wait for it.
    let release = () => {};
    const playing = createFeature(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    ).playAt({ line: 7, unmounted: false })(storyContext());
    await play(storyContext());
    await scenarioPlay(
      { line: 3, unmounted: true },
      runAt,
      testController.signal,
    )(storyContext());
    expect(runs.map(({ line }) => line)).toEqual([3]);
    release();
    await playing;
  });
});

describe("a story test's play: the story's `abortSignal` aborts with its test's (`testSignal`)", () => {
  test.for([false, true])(
    "unmounted: %s: the signal Storybook gave and `testSignal`, either aborting it, on a copy of Storybook's context",
    async (unmounted) => {
      for (const which of ["story", "test"] as const) {
        const story = new AbortController();
        const testController = new AbortController();
        const seen: (AbortSignal | undefined)[] = [];
        const context = { abortSignal: story.signal, mount: none };
        await scenarioPlay(
          { line: 3, unmounted },
          async () => {
            seen.push(currentStory()?.abortSignal);
          },
          testController.signal,
        )(context);
        const [signal] = seen;
        expect(context.abortSignal).toBe(story.signal);
        expect(signal?.aborted).toBe(false);
        (which === "story" ? story : testController).abort();
        expect(signal?.aborted).toBe(true);
      }
    },
  );

  test("without `testSignal` (Storybook's preview), the story's own, untouched", async () => {
    const story = new AbortController();
    const context = { abortSignal: story.signal };
    const { runs, runAt } = recorded();
    await createFeature(runAt).playAt({ line: 3, unmounted: false })(context);
    expect(context.abortSignal).toBe(story.signal);
    expect(runs).toEqual([{ line: 3, story: context }]);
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
