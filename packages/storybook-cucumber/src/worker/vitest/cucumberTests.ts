// A feature file's story tests' calls, as a feature file's tests (`./tests.ts` gives them to a
// feature module: `storyTestsModule`). Its stories module declares the feature's tests itself, as
// the plugin's own feature module does: its tree written as calls
// (`../../core/stories/featureStoriesModule.ts`: a suite's `describe`, a scenario's
// `storyTest(name, { tags }, place)`). The addon declares a story test per story after them, in
// the same module: its generated code's `test` and `testStory` are the ones `cucumberTests` gives
// (`../../core/stories/featureRuntimeModule.ts`, `../../core/vitest/vitestImport.ts`).
//
// - `testStory` gives a scenario's story a test function of its own, marked with its scenario
//   (`../scenarioPlay.ts`): each run of it (an attempt of its test) is the addon's story test of
//   the story with a play made for that run's test (`playIn`), so a play runs its scenario in the
//   test that started it, whenever Storybook calls it. A story's test that timed out as the story
//   loaded goes on loading, and plays as a later test runs: the addon gives Storybook's run no
//   abort. The addon composes a story at each run of its test anyway, from the story it's given.
// - `test` collects such a test by its Gherkin line instead of declaring it.
// - A `storyTest`'s test runs the one collected for its line (looked up as it runs: the addon's
//   calls come after the feature's), with its Gherkin tags as Vitest tags, never concurrent (the
//   support code's module state is shared by every scenario the page runs); a scenario without one
//   (left out by Storybook's tag filter) skips itself, as the addon's own story tests do for its
//   `skip` tags.
//
// Places. Each suite and test is put at its Gherkin place, the one its call carries (`locate`),
// which works around Vitest's page (its bug, `notes/issues.md` 32; plain Storybook has it too,
// `vitest run Cart.stories.ts:5` finds no test where `vitest list` shows one): it puts a task
// where its call is in the module the page was served, and applies a `file:line` filter to that
// before it reads the module's map; the addon prints the module again, so its lines aren't the
// feature file's. Fixed there, `locate` and the calls' places go: the map alone places them, as it
// does for `vitest list`. The map has nothing to say of a place set here: the module's code is
// below the feature's last line (`../../core/vitest/vitestImport.ts`).
//
// The tests are declared on the addon's `test`, not the plugin's worker fixture's: the addon's
// setup file has an `afterEach((ctx) => …)`, which Vitest rejects for a test using fixtures. Any
// other test is the addon's, as it is. Nothing here needs a page (its unit test runs in Node).
import type { RunnerTask, SuiteCollector, TestAPI, TestContext } from "vitest";
import * as vitestModule from "vitest";
import { type PlayedScenario, scenarioOf } from "../scenarioPlay.ts";

/** A test function, as the addon's `test` gets it. */
type TestFunction = (...args: unknown[]) => unknown;

/** The addon's `testStory`: its options (only the story is read here), a test function. */
export type TestStory = (options: { story?: unknown }) => TestFunction;

/** A scenario's play for one run of its test (`test`, that run's context). */
export type PlayIn = (scenario: PlayedScenario, test: TestContext) => unknown;

const scenarioTest = Symbol("storybook-cucumber scenario test");

/** A suite's or a test's Gherkin place, as its call carries it. */
export interface GherkinPlace {
  line: number;
  column: number;
}

/** Puts `task` at its Gherkin `place` (a collected one: a collector has no location). */
export const locate = (
  task: RunnerTask | SuiteCollector | undefined,
  { line, column }: GherkinPlace,
) => {
  if (task && task.type !== "collector") {
    task.location = { line, column };
  }
};

/** A story's `play` (CSF 3: `story.play`; a factory story's, its composed story's). */
const playOf = (story: unknown): unknown =>
  typeof story === "object" && story !== null && "play" in story
    ? story.play
    : undefined;

/**
 * A feature file's `test` and `testStory` (Vitest's `test`, the addon's `testStory`), and its
 * `storyTest` (a scenario's test), a scenario's play made for each run of its test by `playIn`.
 * Each stories module calls it once, as it loads.
 */
export const cucumberTests = (
  test: TestAPI,
  testStory: TestStory,
  playIn: PlayIn,
) => {
  const collected = new Map<number, TestFunction>();
  const declare = test as (...args: unknown[]) => unknown;
  return {
    testStory: (options: Parameters<TestStory>[0]) => {
      const { story } = options;
      const scenario = scenarioOf(playOf(story));
      if (!scenario) {
        return testStory(options);
      }
      // A scenario's story is its stories module's own object: copied with the run's play.
      const run: TestFunction = (context, ...rest) =>
        testStory({
          ...options,
          story: {
            ...(story as object),
            play: playIn(scenario, context as TestContext),
          },
        })(context, ...rest);
      return Object.assign(run, { [scenarioTest]: scenario });
    },
    test: (name: string, ...rest: unknown[]) => {
      const fn = rest.at(-1) as
        ({ [scenarioTest]?: PlayedScenario } & TestFunction) | undefined;
      const scenario = fn?.[scenarioTest];
      if (fn && scenario) {
        collected.set(scenario.line, fn);
        return undefined;
      }
      return declare(name, ...rest);
    },
    /**
     * Declares the test of the scenario, or example, at Gherkin `place`, with its Gherkin tags: the
     * addon's story test collected for its line, or, none collected, skipped.
     */
    storyTest: (
      name: string,
      { tags }: { tags: string[] },
      place: GherkinPlace,
    ) => {
      declare(name, { tags, concurrent: false }, (context: TestContext) => {
        const fn = collected.get(place.line);
        return fn ? fn(context) : context.skip();
      });
      locate(vitestModule.TestRunner.getCurrentSuite().tasks.at(-1), place);
    },
  };
};
