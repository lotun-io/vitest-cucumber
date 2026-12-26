import { describe, expect, test, type TestAPI } from "vitest";
import { cucumberRun, type StoryRun } from "../../feature.ts";
import { cucumberTests, type RunIn, type TestStory } from "../cucumberTests.ts";
import type { StoryMeta } from "../storyMount.ts";

/** The stories whose test ran, by their export. */
const ranStories: string[] = [];

/** The addon's `testStory`, here: a test function saying which story it ran. */
const testStory = ({ exportName }: { exportName?: string }) => {
  return () => {
    ranStories.push(exportName ?? "?");
  };
};

/** A run's runner, here: nothing. */
const runAt = () => Promise.resolve();

/** A run, here: its test's signal, a runner that runs nothing, parts without a limit. */
const runIn: RunIn = (context) => ({
  runAt,
  signal: context.signal,
  parts: {
    signal: context.signal,
    run: async (_name, part) => part((code) => code()),
  },
});

describe("a feature file's story tests, declared on Vitest's own `test` as its stories module declares them", () => {
  const tests = cucumberTests(test, testStory, runIn);

  // The feature's tests, as its stories module writes them: before the addon's.
  tests.storyTest(
    "Adding an item",
    { tags: [] },
    { line: 3, column: 3 },
    "AddingAnItem",
  );

  // The addon's story tests, as its transform writes them after: a story of an export is
  // collected by it, any other test declared as it is.
  tests.test(
    "Adding an item",
    tests.testStory({ story: {}, exportName: "AddingAnItem" }),
  );
  tests.test("A test of the addon's own", tests.testStory({ story: {} }));

  test("each scenario's test ran the story test collected for its export, and the addon's other tests ran as they are", ({
    task,
  }) => {
    // The two declared through `cucumberTests`, before this file's own two.
    const declared = (task.suite?.tasks ?? [])
      .slice(0, 2)
      .map(({ name, result }) => [name, result?.state]);
    expect(declared).toEqual([
      ["Adding an item", "pass"],
      ["A test of the addon's own", "pass"],
    ]);
    // A scenario's story test is declared once: as the feature's, not as the addon's too.
    expect(ranStories).toEqual(["AddingAnItem", "?"]);
  });

  test("each scenario's test is at its Gherkin place, the one its call carries", ({
    task,
  }) => {
    const [adding, own] = task.suite?.tasks ?? [];
    expect(adding?.location).toEqual({ line: 3, column: 3 });
    // The addon's own test: Vitest's place for it, none set here.
    expect(own?.location).not.toEqual({ line: 3, column: 3 });
  });
});

describe("a scenario's test's options", () => {
  /**
   * Three scenarios' story tests declared, in a test (the project's values set): what was declared
   * (a `test` that only records its calls: a tag Vitest's config doesn't define can't be declared).
   */
  const declare = (testStoryOf = testStory) => {
    const declared: unknown[][] = [];
    const record = (...args: unknown[]) => {
      declared.push(args);
    };
    const tests = cucumberTests(
      record as unknown as TestAPI,
      testStoryOf,
      runIn,
    );
    tests.storyTest("Plain", { tags: [] }, { line: 3, column: 3 }, "Plain");
    tests.storyTest(
      "Tagged",
      { tags: ["@smoke"] },
      { line: 5, column: 3 },
      "Tagged",
    );
    tests.storyTest(
      "Slow",
      { tags: ["@slow"] },
      { line: 7, column: 3 },
      "Slow",
    );
    return { declared, tests };
  };

  test("its Gherkin tags as Vitest's, never concurrent, Vitest's timeout off", () => {
    const { declared } = declare();
    expect(declared.map(([name, options]) => [name, options])).toEqual([
      ["Plain", { tags: [], concurrent: false, timeout: 0 }],
      ["Tagged", { tags: ["@smoke"], concurrent: false, timeout: 0 }],
      ["Slow", { tags: ["@slow"], concurrent: false, timeout: 0 }],
    ]);
  });

  test("a scenario with no story test collected (left out by Storybook's tag filter) skips itself, one with its story test doesn't", () => {
    const { declared, tests } = declare();
    // What `storyTest` declared for "Plain": run by hand, on a context that only records a skip (a
    // real test skipping itself would be a skipped test of this file's report).
    const run = declared[0]?.[2] as (context: object) => unknown;
    let skips = 0;
    const context = {
      signal: new AbortController().signal,
      skip: () => {
        skips += 1;
      },
    };
    run(context);
    expect(skips).toBe(1);
    // Another export's story test: still none for "Plain".
    tests.test("Other", tests.testStory({ story: {}, exportName: "Other" }));
    run(context);
    expect(skips).toBe(2);
    tests.test("Plain", tests.testStory({ story: {}, exportName: "Plain" }));
    run(context);
    expect(skips).toBe(2);
  });

  test("a story test of an export given to `test` is collected, not declared; anything else is declared as it is", () => {
    const { declared, tests } = declare();
    const before = declared.length;
    const own = () => undefined;
    expect(
      tests.test("Plain", tests.testStory({ story: {}, exportName: "Plain" })),
    ).toBeUndefined();
    tests.test("The addon's own", { retry: 1 }, own);
    expect(declared.slice(before)).toEqual([
      ["The addon's own", { retry: 1 }, own],
    ]);
  });
});

describe("each run of a scenario's story test", () => {
  /** The addon's `testStory`, here: a test function recording the story it was given, and its run. */
  const recording = () => {
    const ran: { story: unknown; meta?: StoryMeta; context: unknown }[] = [];
    const testStoryOf = ({ story, meta }: Parameters<TestStory>[0]) => {
      return (context: unknown) => {
        ran.push({ story, context, ...(meta && { meta }) });
      };
    };
    return { ran, testStoryOf };
  };

  test("the addon's test of its story as it is, its meta with a `mount` writing that run, made as it starts, on the story's context", async () => {
    const { ran, testStoryOf } = recording();
    const runs: AbortSignal[] = [];
    const tests = cucumberTests(
      (() => undefined) as unknown as TestAPI,
      testStoryOf,
      (context) => {
        runs.push(context.signal);
        return runIn(context);
      },
    );
    const story = { args: { label: "A" } };
    const meta: StoryMeta & { title: string } = { title: "Cart" };
    const scenarioTest = tests.testStory({ story, meta, exportName: "Plain" });
    const contexts = [1, 2].map(() => ({
      signal: new AbortController().signal,
    }));
    for (const context of contexts) {
      await scenarioTest(context);
    }
    expect(runs).toEqual(contexts.map(({ signal }) => signal));
    expect(ran.map(({ context }) => context)).toEqual(contexts);
    const written = ran.map(({ story: given, meta: own }) => {
      expect(given).toBe(story);
      expect(own).toMatchObject({ title: "Cart" });
      const context = { abortSignal: new AbortController().signal } as Record<
        symbol,
        StoryRun | undefined
      >;
      own?.mount?.call({ usesMount: true } as never, context as never);
      return context[cucumberRun]?.signal;
    });
    expect(written).toEqual(runs);
    expect(meta).toEqual({ title: "Cart" });
  });

  test("a test cancelled as its story runs: `finished` waits for the story to end, whatever its end", async () => {
    let fail: (error: Error) => void = () => undefined;
    const declared: unknown[][] = [];
    const tests = cucumberTests(
      ((...args: unknown[]) => declared.push(args)) as unknown as TestAPI,
      () => () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
      runIn,
    );
    tests.storyTest("Plain", { tags: [] }, { line: 3, column: 3 }, "Plain");
    tests.test("Plain", tests.testStory({ story: {}, exportName: "Plain" }));
    await tests.finished();
    const run = declared[0]?.[2] as (context: object) => Promise<void>;
    const ended = run({ signal: new AbortController().signal });
    ended.catch(() => undefined);
    let finished = false;
    const waiting = tests.finished().then(() => {
      finished = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(finished).toBe(false);
    fail(new Error("the story's own"));
    await waiting;
    await expect(ended).rejects.toThrow("the story's own");
  });

  test("a story test without an export (not a stories module's story): the addon's as it is", () => {
    const { ran, testStoryOf } = recording();
    const tests = cucumberTests(
      (() => undefined) as unknown as TestAPI,
      testStoryOf,
      runIn,
    );
    const story = { args: {} };
    const context = { signal: new AbortController().signal };
    tests.testStory({ story })(context);
    expect(ran).toEqual([{ story, context }]);
  });
});
