// A feature file's story tests' calls, as a feature file's tests (`./tests.ts` gives them to a
// stories module's runtime: `storyTestsModule`). Its stories module declares the feature's tests itself, as
// the plugin's own feature module does: its tree written as calls
// (`../../core/stories/featureStoriesModule.ts`: a suite's `describe`, a scenario's
// `storyTest(name, { tags }, place)`). The addon declares a story test per story after them, in
// the same module: its generated code's `test` and `testStory` are the ones `cucumberTests` gives
// (`../../core/stories/featureRuntimeModule.ts`, `../../core/vitest/vitestImport.ts`).
//
// - `testStory` gives a scenario's story a test function of its own, marked with its story's export
//   (every story of a feature's stories module is a scenario's, or Outline row's): each run of it
//   (an attempt of its test) is the addon's story test of a copy of the story with one more
//   `beforeEach`, which writes that run (`runIn`: its scenario's runner, its test's signal) on the
//   story's context (`cucumberRun`, `../feature.ts`), where the module's own play reads it. The run
//   is made as the attempt starts: a story's test that timed out as the story loaded goes on
//   loading, and plays as a later test runs (the addon gives Storybook's run no abort), with its
//   own attempt's run, whose signal is aborted: it plays nothing. (Vitest's test context is the
//   test's, each attempt's signal on it as that attempt runs: read late, it's a later attempt's.)
//   The addon composes a story at each run of its test anyway, from the story it's given.
// - `test` collects such a test by its story's export instead of declaring it.
// - A `storyTest`'s test runs the one collected for its story's export (looked up as it runs: the addon's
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
import { cucumberRun, type StoryRun } from "../feature.ts";

/** A test function, as the addon's `test` gets it. */
type TestFunction = (...args: unknown[]) => unknown;

/** The addon's `testStory`: its options (only the story and its export are read here), a test function. */
export type TestStory = (options: {
  story?: unknown;
  exportName?: string;
}) => TestFunction;

/** A story's context, as the run's `beforeEach` writes on it. */
type RunContext = { abortSignal: AbortSignal } & Record<symbol, unknown>;

/** A scenario's run for one run of its test (`test`, that run's context). */
export type RunIn = (test: TestContext) => StoryRun;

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

/** A story's `beforeEach`, as a list (Storybook takes one or a list). */
const beforeEachOf = (story: unknown): unknown[] => {
  const beforeEach =
    typeof story === "object" && story !== null && "beforeEach" in story
      ? story.beforeEach
      : undefined;
  if (beforeEach === undefined) {
    return [];
  }
  return Array.isArray(beforeEach) ? beforeEach : [beforeEach];
};

/**
 * A feature file's `test` and `testStory` (Vitest's `test`, the addon's `testStory`), and its
 * `storyTest` (a scenario's test), each run of a scenario's test given its run by `runIn`. Each
 * stories module calls it once, as it loads.
 */
export const cucumberTests = (
  test: TestAPI,
  testStory: TestStory,
  runIn: RunIn,
) => {
  const collected = new Map<string, TestFunction>();
  const declare = test as (...args: unknown[]) => unknown;
  return {
    testStory: (options: Parameters<TestStory>[0]) => {
      const { story, exportName } = options;
      if (exportName === undefined) {
        return testStory(options);
      }
      // A scenario's story is its stories module's own object: copied with a `beforeEach` writing
      // the run, made as the run starts, on the story's context, and its `abortSignal`: the
      // story's and the run's test's, combined.
      const run: TestFunction = (context, ...rest) => {
        const storyRun = runIn(context as TestContext);
        return testStory({
          ...options,
          story: {
            ...(story as object),
            beforeEach: [
              ...beforeEachOf(story),
              (storyContext: RunContext) => {
                storyContext[cucumberRun] = storyRun;
                storyContext.abortSignal = AbortSignal.any([
                  storyContext.abortSignal,
                  storyRun.signal,
                ]);
              },
            ],
          },
        })(context, ...rest);
      };
      return Object.assign(run, { [scenarioTest]: exportName });
    },
    test: (name: string, ...rest: unknown[]) => {
      const fn = rest.at(-1) as
        ({ [scenarioTest]?: string } & TestFunction) | undefined;
      const exportName = fn?.[scenarioTest];
      if (fn && exportName !== undefined) {
        collected.set(exportName, fn);
        return undefined;
      }
      return declare(name, ...rest);
    },
    /**
     * Declares the test of the scenario, or example, at Gherkin `place`, with its Gherkin tags: the
     * addon's story test collected for its story's export (`exportName`), or, none collected (or
     * no export: the plan names one for each test), skipped.
     */
    storyTest: (
      name: string,
      { tags }: { tags: string[] },
      place: GherkinPlace,
      exportName: string | null,
    ) => {
      declare(name, { tags, concurrent: false }, (context: TestContext) => {
        const fn = exportName === null ? undefined : collected.get(exportName);
        return fn ? fn(context) : context.skip();
      });
      locate(vitestModule.TestRunner.getCurrentSuite().tasks.at(-1), place);
    },
  };
};
