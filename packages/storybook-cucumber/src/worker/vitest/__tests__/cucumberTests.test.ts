import { describe, expect, test, type TestAPI } from "vitest";
import { cucumberRun, type StoryRun } from "../../feature.ts";
import { cucumberTests, type RunIn } from "../cucumberTests.ts";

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

/** A run, here: its test's signal, a runner that runs nothing. */
const runIn: RunIn = (context) => ({ runAt, signal: context.signal });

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

  test("its Gherkin tags as Vitest's, never concurrent (Vitest's timeouts, as for a feature file's)", () => {
    const { declared } = declare();
    expect(declared.map(([name, options]) => [name, options])).toEqual([
      ["Plain", { tags: [], concurrent: false }],
      ["Tagged", { tags: ["@smoke"], concurrent: false }],
      ["Slow", { tags: ["@slow"], concurrent: false }],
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
    const ran: { story: unknown; context: unknown }[] = [];
    const testStoryOf = ({ story }: { story?: unknown }) => {
      return (context: unknown) => {
        ran.push({ story, context });
      };
    };
    return { ran, testStoryOf };
  };

  /** A story's `beforeEach` list run on a context, as Storybook runs it. */
  const runBeforeEach = (story: unknown, context: object) => {
    for (const fn of (story as { beforeEach: ((c: object) => void)[] })
      .beforeEach) {
      fn(context);
    }
  };

  test("the addon's test of a copy of its story, a last `beforeEach` writing that run (made as it starts) and the combined `abortSignal` on the story's context", () => {
    const { ran, testStoryOf } = recording();
    const runs: AbortSignal[] = [];
    const tests = cucumberTests(
      (() => undefined) as unknown as TestAPI,
      testStoryOf,
      (context) => {
        runs.push(context.signal);
        return { runAt, signal: context.signal };
      },
    );
    const own = () => undefined;
    const story = { args: { label: "A" }, beforeEach: own };
    const scenarioTest = tests.testStory({ story, exportName: "Plain" });
    const firstTest = new AbortController();
    const first = { signal: firstTest.signal };
    const second = { signal: new AbortController().signal };
    scenarioTest(first);
    scenarioTest(second);
    expect(runs).toEqual([first.signal, second.signal]);
    expect(ran.map(({ context }) => context)).toEqual([first, second]);
    const [one, two] = ran.map(({ story: copy }) => copy as typeof story);
    // The story's own `beforeEach` first, its other annotations as they are.
    expect(one).toMatchObject({ args: { label: "A" } });
    expect(one?.beforeEach).toHaveLength(2);
    expect((one?.beforeEach as unknown as unknown[])[0]).toBe(own);
    // Each run's `beforeEach` writes its own run, and the story's `abortSignal`: Storybook's and
    // the run's test's, combined.
    const stories = [new AbortController(), new AbortController()];
    const contexts = stories.map(({ signal }) => ({
      abortSignal: signal,
    })) as ({ abortSignal: AbortSignal } & Record<
      symbol,
      StoryRun | undefined
    >)[];
    runBeforeEach(one, contexts[0] ?? {});
    runBeforeEach(two, contexts[1] ?? {});
    expect(contexts.map((context) => context[cucumberRun]?.signal)).toEqual([
      first.signal,
      second.signal,
    ]);
    expect(contexts.map(({ abortSignal }) => abortSignal.aborted)).toEqual([
      false,
      false,
    ]);
    firstTest.abort();
    stories[1]?.abort();
    expect(contexts.map(({ abortSignal }) => abortSignal.aborted)).toEqual([
      true,
      true,
    ]);
    // The stories module's own story is left as it is.
    expect(story.beforeEach).toBe(own);
  });

  test("a story's `beforeEach` list, or none, kept before the run's", () => {
    const { ran, testStoryOf } = recording();
    const tests = cucumberTests(
      (() => undefined) as unknown as TestAPI,
      testStoryOf,
      runIn,
    );
    const a = () => undefined;
    const b = () => undefined;
    const context = { signal: new AbortController().signal };
    tests.testStory({ story: { beforeEach: [a, b] }, exportName: "One" })(
      context,
    );
    tests.testStory({ story: {}, exportName: "Two" })(context);
    const [listed, none] = ran.map(
      ({ story }) => (story as { beforeEach: unknown[] }).beforeEach,
    );
    expect(listed).toHaveLength(3);
    expect(listed?.slice(0, 2)).toEqual([a, b]);
    expect(none).toHaveLength(1);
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
