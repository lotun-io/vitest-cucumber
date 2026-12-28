// A scenario's story's test (`../storyTest.ts`) on a `testStory` that runs a story as Storybook does:
// which part each of the story's functions is timed in, and what each part waits for.
import { describe, expect, test, type TestContext } from "vitest";
import type { StoryContextLike } from "../../story.ts";
import { runStoryTest, type TestStory } from "../storyTest.ts";

type Fn = (context: StoryContext) => unknown;

/** What a story, or its meta, has here. */
interface Annotations {
  loaders?: Fn | Fn[];
  beforeEach?: Fn;
  afterEach?: Fn;
  play?: (context: StoryContext) => unknown;
  mount?: (context: StoryContext) => (...args: unknown[]) => Promise<unknown>;
}

interface StoryContext extends StoryContextLike {
  loaded: object;
  canvas: string;
  renderToCanvas: () => Promise<void>;
  mount: (...args: unknown[]) => Promise<unknown>;
  context: StoryContext;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** What ran, in order, each in the part timed then (`-`: in none). */
const track = () => {
  const ran: string[] = [];
  let part = "-";
  return {
    ran,
    log: (what: string) => void ran.push(`${part}: ${what}`),
    timed: async (name: string, code: () => unknown) => {
      part = name;
      try {
        await code();
      } finally {
        part = "-";
      }
    },
  };
};

/** The Vitest addon's `testStory`: a story's parts in Storybook's order (the meta's first), one call. */
const testStory: TestStory = (options) => async () => {
  const { story, meta } = options as unknown as {
    story: Annotations;
    meta: Annotations;
  };
  const context = {
    abortSignal: new AbortController().signal,
    canvas: "the canvas",
    renderToCanvas: async () => undefined,
  } as unknown as StoryContext;
  context.context = context;
  context.mount = meta.mount?.(context) as StoryContext["mount"];
  for (const loaders of [meta.loaders, story.loaders]) {
    const loaded = await Promise.all(
      [loaders ?? []].flat().map((loader) => loader(context)),
    );
    context.loaded = Object.assign({}, context.loaded, ...loaded) as object;
  }
  await meta.beforeEach?.(context);
  await story.beforeEach?.(context);
  // Storybook renders the story unless its play destructures `mount`.
  if (!/^\(\{\s*mount/.test(String(story.play))) {
    await context.mount();
  }
  await story.play?.(context);
  await story.afterEach?.(context);
};

/** Runs the test of a scenario on `story`, its scenario `runScenario` (given the story's `mount`). */
const run = async (
  story: Annotations,
  {
    meta = {},
    unmounted = false,
    signal = new AbortController().signal,
    tracked = track(),
    scenario = () => Promise.resolve(),
  }: {
    meta?: Annotations;
    unmounted?: boolean;
    signal?: AbortSignal;
    tracked?: ReturnType<typeof track>;
    scenario?: () => Promise<void>;
  } = {},
) => {
  const error = await runStoryTest(
    testStory,
    {
      line: 3,
      exportName: "One",
      storyId: "cart--one",
      story,
      meta,
      unmounted,
    },
    {} as TestContext,
    {
      signal,
      timed: tracked.timed,
      runScenario: async (line) => {
        tracked.log(`the scenario at ${String(line)}`);
        await scenario();
      },
    },
  ).then(
    () => undefined,
    (thrown: unknown) => thrown as Error,
  );
  return { ran: tracked.ran, error };
};

describe("each of the story's functions in its own part, the scenario in none", () => {
  /** A story whose functions say they run, some time after their part began. */
  const talking = (log: (what: string) => void, whose: string) => {
    const says = (what: string) => async () => {
      await wait(5);
      log(`${whose} ${what}`);
      await wait(5);
      log(`${whose} ${what} done`);
    };
    return {
      loaders: [says("loader")],
      beforeEach: says("beforeEach"),
      afterEach: says("afterEach"),
    };
  };
  const mount = (log: (what: string) => void) => () => async () => {
    await wait(5);
    log("render");
  };

  test("a story Storybook renders", async () => {
    const tracked = track();
    const { log } = tracked;
    const { ran, error } = await run(talking(log, "story"), {
      meta: { ...talking(log, "meta"), mount: mount(log) },
      tracked,
    });
    expect(error).toBeUndefined();
    expect(ran).toEqual([
      "Loaders: meta loader",
      "Loaders: meta loader done",
      "Loaders: story loader",
      "Loaders: story loader done",
      "beforeEach: meta beforeEach",
      "beforeEach: meta beforeEach done",
      "beforeEach: story beforeEach",
      "beforeEach: story beforeEach done",
      "Render: render",
      "-: the scenario at 3",
      "afterEach: story afterEach",
      "afterEach: story afterEach done",
    ]);
  });

  test("a story a step renders: no Render part, the render in the scenario; one no step renders", async () => {
    for (const mounts of [true, false]) {
      const tracked = track();
      const { log } = tracked;
      let context: StoryContext | undefined;
      const { ran, error } = await run(
        {
          beforeEach: (given) => {
            context = given;
            log("beforeEach");
          },
          afterEach: () => log("afterEach"),
        },
        {
          meta: { mount: mount(log) },
          unmounted: true,
          tracked,
          scenario: async () => {
            if (mounts) {
              await context?.mount();
            }
          },
        },
      );
      expect(error).toBeUndefined();
      expect(ran).toEqual([
        "beforeEach: beforeEach",
        "-: the scenario at 3",
        ...(mounts ? ["-: render"] : []),
        "afterEach: afterEach",
      ]);
    }
  });
});

test("a part's own error is the test's, and no scenario runs after it", async () => {
  const fails = () => {
    throw new Error("its own");
  };
  for (const story of [
    { loaders: [fails] },
    { beforeEach: fails },
    { mount: () => async () => fails() },
  ]) {
    const { mount, ...rest } = story as Annotations;
    const { ran, error } = await run(rest, { meta: { mount } });
    expect(error?.message).toBe("its own");
    expect(ran).toEqual([]);
  }
  const { ran, error } = await run({ afterEach: fails });
  expect(error?.message).toBe("its own");
  expect(ran).toEqual(["-: the scenario at 3"]);
});

test("the scenario's failure is the test's, the story's `afterEach` not run", async () => {
  const tracked = track();
  const { ran, error } = await run(
    { afterEach: () => tracked.log("afterEach") },
    { tracked, scenario: () => Promise.reject(new Error("the step's own")) },
  );
  expect(error?.message).toBe("the step's own");
  expect(ran).toEqual(["-: the scenario at 3"]);
});

test("what the story's own loaders give is its `loaded`, over its meta's; one that isn't in a list too", async () => {
  let loaded: unknown;
  const beforeEach = (context: StoryContext) => {
    loaded = context.loaded;
  };
  await run(
    { loaders: [() => ({ a: 1, b: 1 }), async () => ({ b: 2 })], beforeEach },
    { meta: { loaders: [() => ({ meta: true, a: 0 })] } },
  );
  expect(loaded).toEqual({ meta: true, a: 1, b: 2 });
  await run({ loaders: () => ({ c: 3 }), beforeEach });
  expect(loaded).toEqual({ c: 3 });
});

test("the story's `abortSignal` aborts with its test's", async () => {
  const cancel = new AbortController();
  let signal: AbortSignal | undefined;
  const { ran } = await run(
    {
      loaders: (context) => {
        ({ abortSignal: signal } = context);
      },
    },
    {
      signal: cancel.signal,
      scenario: async () => cancel.abort(new Error("cancelled")),
    },
  );
  expect(ran).toEqual(["-: the scenario at 3"]);
  expect(signal?.reason).toEqual(new Error("cancelled"));
});

test("a story that ends without playing its scenario is an error, never a passed test", async () => {
  const cancelled = await run({}, { signal: AbortSignal.abort() });
  expect(cancelled.ran).toEqual([]);
  expect(cancelled.error?.message).toContain(
    "the story ended without playing its scenario",
  );
});
