// A feature module's exports in story tests: the feature's story tests' calls
// (`./cucumberTests.ts`: how a scenario's story test is collected and run as the feature file's
// own test, at its Gherkin place), its feature's `playAt` and the rest (`../feature.ts`), on the
// plugin's feature runtime with the story host (`../story.ts`). The file's `beforeAll` sets up the
// plugin's worker fixture (the support code, BeforeAll and AfterAll), whose runtime runs each
// scenario (`runScenario`) in the test whose run its play was made for: that test's abort and skip,
// each step's code a step of the play's story (`../story.ts`), and nothing once the test is over
// (its abort, as Vitest times it out). Browser-safe.
import {
  featureRuntime,
  type Feature,
} from "@lotun/vitest-cucumber/internal/worker";
import * as vitestModule from "vitest";
import { createFeature, scenarioPlay } from "../feature.ts";
import {
  cucumberTests,
  locate,
  type GherkinPlace,
  type TestStory,
} from "./cucumberTests.ts";
import { storyHost } from "./storyHost.ts";

/** What a feature module's story tests are made from: the addon's (they resolve from the project). */
interface StoryTests {
  testStory: TestStory;
  convertToFilePath: unknown;
}

/** The story host's feature runtime. */
const runtimeOf = featureRuntime(storyHost);

/**
 * A feature module's exports in story tests (`../../core/stories/featureRuntimeModule.ts` writes
 * its call), which its stories module imports: `storyTests` and `feature` for its own code, and for
 * the addon's test code `testStory`, `convertToFilePath` and `vitest`: the addon's `testStory`
 * marking a scenario's test, Vitest's exports with a `test` collecting the scenarios' tests.
 * `storyTests` takes the feature and its support code to load (as the file runs, the worker
 * fixture: not as it's collected) and gives back the calls the module declares the feature's
 * tests with.
 */
export const storyTestsModule = ({
  testStory,
  convertToFilePath,
}: StoryTests) => {
  /**
   * Runs the scenario at a Gherkin line in a test. Set by `storyTests`, which the stories module
   * calls as it loads: before any of its tests runs.
   */
  let runScenario!: ReturnType<typeof runtimeOf>["runScenario"];
  // A run's play: its scenario in that run's test, its abort and skip the test's, each step's code
  // a step of the play's story.
  const tests = cucumberTests(vitestModule.test, testStory, (scenario, test) =>
    scenarioPlay(
      scenario,
      (line, _context, aroundStep) =>
        runScenario(line, {
          signal: test.signal,
          skip: test.skip,
          aroundStep,
        }),
      test.signal,
    ),
  );
  return {
    testStory: tests.testStory,
    storyTests: ({
      feature,
      importSupport,
    }: {
      feature: Feature;
      importSupport: () => Promise<void>;
    }) => {
      const runtime = runtimeOf({ feature, importSupport });
      runScenario = runtime.runScenario;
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
    // The stories module's own plays say which scenario each story plays, and play nothing: a
    // test's run plays its own.
    feature: createFeature(),
  };
};
