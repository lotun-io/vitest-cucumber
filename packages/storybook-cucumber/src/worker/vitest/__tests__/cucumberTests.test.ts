import { describe, expect, test, type TestAPI } from "vitest";
import { markScenario } from "../../scenarioPlay.ts";
import { cucumberTests, type PlayIn } from "../cucumberTests.ts";

/** The stories whose test ran, by their export. */
const ranStories: string[] = [];

/** The addon's `testStory`, here: a test function saying which story it ran. */
const testStory = ({ story }: { story?: unknown }) => {
  const { name } = story as { name: string };
  return () => {
    ranStories.push(name);
  };
};

/** A scenario's story (its `play` marked with its line), and any other story. */
const scenarioStory = (name: string, line: number) => ({
  name,
  play: markScenario(async () => undefined, { line, unmounted: false }),
});
const plainStory = (name: string) => ({ name, play: async () => undefined });

/** A run's play, here: what it was made of (its scenario, the run's test). */
const playIn: PlayIn = (scenario, run) => ({ scenario, run });

describe("a feature file's story tests, declared on Vitest's own `test` as its stories module declares them", () => {
  const tests = cucumberTests(test, testStory, playIn);

  // The feature's tests, as its stories module writes them: before the addon's.
  tests.storyTest("Adding an item", { tags: [] }, { line: 3, column: 3 });

  // The addon's story tests, as its transform writes them after: a scenario's is collected
  // by its line, any other declared as it is.
  tests.test(
    "Adding an item",
    tests.testStory({ story: scenarioStory("AddingAnItem", 3) }),
  );
  tests.test(
    "A story of the stories file's own",
    tests.testStory({ story: plainStory("Plain") }),
  );

  test("each scenario's test ran the story test collected for its line, and the addon's other tests ran as they are", ({
    task,
  }) => {
    // The two declared through `cucumberTests`, before this file's own two.
    const declared = (task.suite?.tasks ?? [])
      .slice(0, 2)
      .map(({ name, result }) => [name, result?.state]);
    expect(declared).toEqual([
      ["Adding an item", "pass"],
      ["A story of the stories file's own", "pass"],
    ]);
    // A scenario's story test is declared once: as the feature's, not as the addon's too.
    expect(ranStories).toEqual(["AddingAnItem", "Plain"]);
  });

  test("each scenario's test is at its Gherkin place, the one its call carries", ({
    task,
  }) => {
    const [adding, plain] = task.suite?.tasks ?? [];
    expect(adding?.location).toEqual({ line: 3, column: 3 });
    // The addon's own test: Vitest's place for it, none set here.
    expect(plain?.location).not.toEqual({ line: 3, column: 3 });
  });
});

describe("a scenario's test's options", () => {
  /**
   * Three scenarios' story tests declared, in a test (the project's values set): what was declared
   * (a `test` that only records its calls: a tag Vitest's config doesn't define can't be declared).
   */
  const declare = () => {
    const declared: unknown[][] = [];
    const record = (...args: unknown[]) => {
      declared.push(args);
    };
    const tests = cucumberTests(
      record as unknown as TestAPI,
      testStory,
      playIn,
    );
    tests.storyTest("Plain", { tags: [] }, { line: 3, column: 3 });
    tests.storyTest("Tagged", { tags: ["@smoke"] }, { line: 5, column: 3 });
    tests.storyTest("Slow", { tags: ["@slow"] }, { line: 7, column: 3 });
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
    // What `storyTest` declared for "Plain" (line 3): run by hand, on a context that only records
    // a skip (a real test skipping itself would be a skipped test of this file's report).
    const run = declared[0]?.[2] as (context: { skip: () => void }) => unknown;
    let skips = 0;
    const context = {
      skip: () => {
        skips += 1;
      },
    };
    run(context);
    expect(skips).toBe(1);
    tests.test("Plain", tests.testStory({ story: scenarioStory("Plain", 3) }));
    run(context);
    expect(skips).toBe(1);
  });

  test("a scenario's story test given to `test` is collected, not declared; anything else is declared as it is", () => {
    const { declared, tests } = declare();
    const before = declared.length;
    const own = () => undefined;
    expect(
      tests.test(
        "Plain",
        tests.testStory({ story: scenarioStory("Plain", 3) }),
      ),
    ).toBeUndefined();
    tests.test("The addon's own", { retry: 1 }, own);
    expect(declared.slice(before)).toEqual([
      ["The addon's own", { retry: 1 }, own],
    ]);
  });
  test("each run of a scenario's story test is the addon's test of its story with a play made for that run; any other story's is the addon's as it is", () => {
    const ran: unknown[] = [];
    /** The addon's `testStory`, here: a test function recording its story and its run. */
    const recording = ({ story }: { story?: unknown }) => {
      const own = (run: unknown) => {
        ran.push({ story, run });
      };
      return own;
    };
    const tests = cucumberTests(
      (() => undefined) as unknown as TestAPI,
      recording,
      playIn,
    );
    const story = scenarioStory("Plain", 3);
    const scenarioTest = tests.testStory({ story });
    const first = { attempt: 1 };
    const second = { attempt: 2 };
    scenarioTest(first);
    scenarioTest(second);
    const scenario = { line: 3, unmounted: false };
    expect(ran).toEqual([
      {
        story: { name: "Plain", play: { scenario, run: first } },
        run: first,
      },
      {
        story: { name: "Plain", play: { scenario, run: second } },
        run: second,
      },
    ]);
    // The stories module's own story is left as it is.
    expect(story.play).toBeTypeOf("function");
    ran.length = 0;
    const plain = plainStory("Other");
    tests.testStory({ story: plain })(first);
    expect(ran).toEqual([{ story: plain, run: first }]);
  });
});
