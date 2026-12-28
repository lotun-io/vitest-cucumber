// A feature file's story tests' calls, as a feature file's tests (`./tests.ts` gives them to a
// stories module's runtime: `storyTestsModule`). Its stories module declares the feature's tests itself, as
// the plugin's own feature module does: its tree written as calls
// (`../../core/stories/featureStoriesModule.ts`: a suite's `describe`, a scenario's
// `storyTest(name, { tags }, place)`). The addon declares a story test per story after them, in
// the same module: its generated code's `test` and `testStory` are the ones `cucumberTests` gives
// (`../../core/stories/featureRuntimeModule.ts`, `../../core/vitest/vitestImport.ts`).
//
// - `testStory` gives a scenario's story a test function of its own, kept with its story's export
//   (every story of a feature's stories module is a scenario's, or Outline row's): each run of it
//   (an attempt of its test) is the addon's story test of the story with a `mount` of ours on its meta
//   (`./storyMount.ts`), which Storybook calls before anything of the story runs: it writes that run
//   (`runIn`: its scenario's runner, its test's signal) on the story's context (`runKey`,
//   `../feature.ts`), where the module's own play reads it, and times each part of the story.
// - Vitest times no scenario's test (`timeout: 0`): the runtime times the scenario, the run's `parts`
//   the rest (the plugin's `worker/vitest/hostParts.ts`): what comes before the story's loaders (the
//   viewport, the last story's cleanup), its loaders, `beforeEach`, render and `afterEach`. A cancel
//   ends the test at once: its scenario is waited for, its errors shown (the plugin's
//   `worker/vitest/feature.ts`), what Storybook does after it isn't.
// - `test` collects such a test by its story's export instead of declaring it.
// - A `storyTest`'s test runs the one collected for its story's export (looked up as it runs: the addon's
//   calls come after the feature's), with its story's tags as Vitest tags, never concurrent (the
//   support code's module state is shared by every scenario the page runs); a scenario without one
//   (left out by Storybook's tag filter) skips itself, as the addon's own story tests do for its
//   `skip` tags.
//
// Places. Each suite and test is put at its Gherkin place, the one its call carries (`locate`),
// which works around Vitest's page (its bug, `docs/content/developers/issues.mdx` 32; plain
// Storybook has it too,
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
// Vitest's hosts only.
import type { HostParts } from "@lotun/vitest-cucumber/internal/worker";
import type { RunnerTask, SuiteCollector, TestAPI, TestContext } from "vitest";
import * as vitestModule from "vitest";
import type { StoryRun } from "../feature.ts";
import { storyMount, type StoryMeta } from "./storyMount.ts";

/** A test function, as the addon's `test` gets it. */
type TestFunction = (...args: unknown[]) => unknown;

/** The addon's `testStory`: its options (only the meta and the export are read here), a test function. */
export type TestStory = (options: {
  story?: unknown;
  meta?: StoryMeta;
  exportName?: string;
}) => TestFunction;

/** A scenario's run for one run of its test (`test`, that run's context). */
export type RunIn = (test: TestContext) => TimedRun;

/** A scenario's run, with what times the rest of its story. */
export interface TimedRun extends StoryRun {
  parts: HostParts;
}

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
  /** Each scenario's test function, with its story's export: `testStory`'s, for `test` to collect. */
  const exportNames = new Map<unknown, string>();
  const collected = new Map<string, TestFunction>();
  const declare = test as (...args: unknown[]) => unknown;
  return {
    testStory: (options: Parameters<TestStory>[0]) => {
      const { exportName } = options;
      if (exportName === undefined) {
        return testStory(options);
      }
      const storyTest: TestFunction = async (context, ...rest) => {
        const storyRun = runIn(context as TestContext);
        // Cancelled already: its story isn't started.
        storyRun.signal.throwIfAborted();
        const { mount, loading } = storyMount(storyRun, options.meta);
        const test = Promise.resolve(
          testStory({ ...options, meta: { ...options.meta, mount } })(
            context,
            ...rest,
          ),
        );
        // Its failure is the test's below, but for a story that never got to its loaders.
        test.catch(() => undefined);
        await storyRun.parts.run("Story", () => Promise.race([loading, test]));
        await test;
      };
      exportNames.set(storyTest, exportName);
      return storyTest;
    },
    test: (name: string, ...rest: unknown[]) => {
      const fn = rest.at(-1);
      const exportName = exportNames.get(fn);
      if (exportName !== undefined) {
        collected.set(exportName, fn as TestFunction);
        return undefined;
      }
      return declare(name, ...rest);
    },
    /**
     * Declares the test of the scenario, or example, at Gherkin `place`, with its story's tags (`tags`):
     * it runs the addon's story test collected for its story's export (`exportName`), or, none
     * collected (or no export: the plan names one for each test), skips itself.
     */
    storyTest: (
      name: string,
      { tags }: { tags: string[] },
      place: GherkinPlace,
      exportName: string | null,
    ) => {
      declare(
        name,
        { tags, concurrent: false, timeout: 0 },
        (context: TestContext) => {
          const fn =
            exportName === null ? undefined : collected.get(exportName);
          return fn ? fn(context) : context.skip();
        },
      );
      locate(vitestModule.TestRunner.getCurrentSuite().tasks.at(-1), place);
    },
  };
};
