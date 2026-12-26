// A stories module's runtime in story tests: the feature's story tests' calls
// (`./cucumberTests.ts`: how a scenario's story test is collected and run as the feature file's
// own test, at its Gherkin place), its feature's `play` and the rest (`../feature.ts`), on the
// plugin's feature runtime with browser mode's host (`../story.ts`). The file's `beforeAll` sets up the
// plugin's worker fixture (the support code, BeforeAll and AfterAll), whose runtime runs each
// scenario (`runScenario`) in the test whose run its story's context carries: that test's abort and
// skip, each step's code a step of the playing story (`../story.ts`), what Storybook does around it
// timed as a part of the story (`./cucumberTests.ts`). After each test, a cancelled one's story is
// waited for. Browser-safe.
import {
  browserHost,
  featureRuntime,
  type Feature,
} from "@lotun/vitest-cucumber/internal/worker";
import * as vitestModule from "vitest";
import { createFeature } from "../feature.ts";
import {
  cucumberTests,
  locate,
  type GherkinPlace,
  type TestStory,
} from "./cucumberTests.ts";

/** What a stories module's runtime is made of: the addon's (they resolve from the project). */
interface StoryTests {
  testStory: TestStory;
  convertToFilePath: unknown;
}

/** Browser mode's feature runtime (the Storybook steps' placeholders: the support code's own). */
const runtimeOf = featureRuntime(browserHost);

/**
 * A stories module's runtime in story tests, which the module makes as it loads
 * (`../../core/stories/featureRuntimeModule.ts` writes its call): `storyTests` and `feature` for
 * its own code, and for the addon's test code `testStory`, `convertToFilePath` and `vitest`: the
 * addon's `testStory` marking a scenario's test, Vitest's exports with a `test` collecting the
 * scenarios' tests.
 * `storyTests` takes the feature and its support code to load (as the file runs, the worker
 * fixture: not as it's collected) and gives back the calls the module declares the feature's
 * tests with.
 */
export const storyTestsModule = ({
  testStory,
  convertToFilePath,
}: StoryTests) => {
  /**
   * The feature's runtime: runs the scenario at a Gherkin line in a test. Set by `storyTests`, which the stories module
   * calls as it loads: before any of its tests runs.
   */
  let runtime!: ReturnType<typeof runtimeOf>;
  // A run: its scenario in that run's test, its abort and skip the test's, each step's code a step
  // of the story playing it.
  const tests = cucumberTests(vitestModule.test, testStory, (test) => {
    const parts = runtime.parts(test);
    return {
      signal: test.signal,
      parts,
      runAt: (line, _context, around) =>
        runtime.runScenario(line, {
          tags: test.task.tags ?? [],
          signal: test.signal,
          skip: test.skip,
          // Storybook's `step` around a step's code: a part of its own, the code timed by the runtime.
          around: (info, run) =>
            info.kind === "Step"
              ? parts.run("Storybook's step", (untimed) =>
                  around(info, () => untimed(run)),
                )
              : around(info, run),
        }),
    };
  });
  return {
    testStory: tests.testStory,
    storyTests: ({
      feature,
      importSupport,
    }: {
      feature: Feature;
      importSupport: Parameters<typeof runtimeOf>[0]["importSupport"];
    }) => {
      runtime = runtimeOf({ feature, importSupport });
      vitestModule.afterEach(() => tests.finished(), 0);
      return {
        /** A suite of the feature's (the feature, a rule, an outline), at its Gherkin `place`. */
        describe: (name: string, place: GherkinPlace, body: () => void) => {
          vitestModule.describe(name, () => {
            locate(vitestModule.TestRunner.getCurrentSuite().suite, place);
            body();
          });
        },
        storyTest: tests.storyTest,
      };
    },
    convertToFilePath,
    vitest: { ...vitestModule, test: tests.test },
    // The stories module's own plays, each run's scenario played by the run its test writes on the
    // story's context (`./cucumberTests.ts`).
    feature: createFeature(),
  };
};
